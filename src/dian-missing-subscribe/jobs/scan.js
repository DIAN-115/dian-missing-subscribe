import {
  KEYS, DEFAULT_CONFIG, normalizeConfig, normalizeRules, expandEpisodes, episodesText,
  seasonLabel, poolKey, isoNow, pushHistory, ruleTitleMatch, importLegacyLedger, nameKey,
  isCoveredComplete,
} from './lib/state.js'
import { listSeries, candidateSeasons, missingEpisodes, findSeriesByTmdb } from './lib/emby.js'
import { createIntent, listPool } from './lib/pool.js'
import { createProbeBudget, findCoveredElsewhere, seriesHasAnyEpisode } from './lib/alias.js'
import { mapLimit } from './lib/util.js'
import { acquireScanLock, releaseScanLock } from './lib/scanlock.js'
import { classifyCheckpoint } from './lib/recover.js'
import { loadTmdbCache, saveTmdbCache, tvSeasonsCached } from './lib/tmdbcache.js'
import { loadCoverCache, saveCoverCache, cachedVerdict, rememberVerdict } from './lib/covercache.js'

const DAY_MS = 24 * 60 * 60 * 1000
const PARALLEL = 12

export async function run(ctx, input) {
  const lockOwner = `scan:${ctx.task.id || ''}`
  const lock = await acquireScanLock(ctx, lockOwner)
  if (lock.locked) {
    await ctx.task.log('上一轮扫描/核对仍在进行，本轮跳过，留到下次触发')
    return { skipped: 'busy' }
  }
  try {
    await ctx.task.checkpoint({ started: true, stage: 'scan', committed: false })
    const stat = await runInner(ctx, input)
    await ctx.task.checkpoint({ done: true, result: stat })
    return stat
  } finally {
    await releaseScanLock(ctx, lockOwner)
  }
}

async function runInner(ctx, input) {
  const manual = Boolean(input && input.manual)
  const trigger = manual ? '手动触发' : String((input && input.trigger) || '定时运行')
  const config = normalizeConfig(await ctx.storage.get(KEYS.config))
  if (!manual && !config.autoRun) {
    await ctx.task.log('自动运行已关闭，跳过本轮')
    return { skipped: 'auto_run_off' }
  }

  const rules = normalizeRules(await ctx.storage.get(KEYS.rules)).filter((rule) => rule.enabled)
  const storedSubs = await ctx.storage.get(KEYS.subs)
  const subs = Array.isArray(storedSubs) ? storedSubs : []
  if (!subs.length) {
    // 升级到 1.1.x 后第一次运行：把 1.0.x 的账本接管过来。
    const legacy = await ctx.storage.get(KEYS.legacyLedger)
    const imported = importLegacyLedger(legacy)
    if (imported.length) {
      subs.push(...imported)
      await ctx.task.log(`已接管旧账本 ${imported.length} 条订阅`)
      await ctx.storage.set(KEYS.subs, subs)
    }
  }
  const cooldown = asObject(await ctx.storage.get(KEYS.cooldown))
  const storedHistory = await ctx.storage.get(KEYS.history)
  let history = Array.isArray(storedHistory) ? storedHistory : []

  const startedAt = Date.now()
  const stat = { checked: 0, created: 0, subscribed: 0, merged: 0, skipped: 0, failed: 0 }
  const points = []
  const futureList = []
  const awaiting = []

  if (!rules.length) {
    await ctx.task.log('没有启用中的规则')
    await saveLastRun(ctx, { at: isoNow(startedAt), trigger, ...stat, note: '没有启用中的规则' })
    return stat
  }

  // 只看自己的账本：别的插件建的订阅不合并、不计数、不写记录，也不作为判断依据。
  const ownKeys = new Set(subs.map((sub) => sub.key))
  const knownKeys = new Set(ownKeys)
  // 自己的订阅在池里要是没了（被别的插件或人清掉），这季就当没订，重新建回来。
  let pool = null
  try {
    pool = await listPool(ctx, 'tv')
  } catch (error) {
    await ctx.task.log(`读取订阅池失败：${error.message}`)
  }
  if (pool) {
    // 以宿主订阅池为准：账本里有、池里没了的季，重新订回来。
    const alive = new Set(pool.map((item) => poolKey(item)))
    ownKeys.forEach((key) => {
      if (alive.has(key)) return
      const cool = cooldown[key]
      // 冷却内（含被撤订记的短冷却）：本轮仍视为在订，不重建，留到冷却结束。
      if (cool && Number(cool.until || 0) > startedAt) return
      ownKeys.delete(key)
      knownKeys.delete(key)
    })
  }

  const probeBudget = createProbeBudget(60)
  const tmdbCache = await loadTmdbCache(ctx)
  const coverCache = await loadCoverCache(ctx)
  const runSeq = Math.floor(Date.now() / 3600000) % 3

  const candidates = []
  const libNames = new Set()
  let totalSeries = 0
  for (const rule of rules) {
    let series = []
    try {
      series = await listSeries(ctx, rule)
    } catch (error) {
      await ctx.task.log(`规则「${rule.name}」读取剧集失败：${error.message}`)
      continue
    }
    totalSeries += series.length
    for (const item of series) {
      const libTitle = nameKey(item.name)
      if (libTitle) libNames.add(libTitle)
      const title = String(item.name || '')
      if (!title || !ruleTitleMatch(title, rule)) continue
      const tmdbId = tmdbOf(item)
      if (!tmdbId) continue
      candidates.push({ rule, item, title, tmdbId, series })
    }
  }
  await ctx.task.update({ stage: '读取剧集信息', total: candidates.length, done: 0 })

  // 第一遍：并行把 TMDB 季信息、缺集一起取回来（只取还没订阅、没在冷却里的季）。
  let done = 0
  const memo = new Map()
  const reading = await mapLimit(candidates, PARALLEL, async (task) => {
    if (ctx.remaining() < 25000) return null
    let tv
    try {
      tv = await tvSeasonsCached(ctx, tmdbCache, task.tmdbId)
    } catch (error) {
      await ctx.task.log(`读取 TMDB ${task.tmdbId} 失败：${error.message}`)
      done += 1
      return null
    }
    const tvStatus = String((tv && tv.status) || '')
    const ruleStatus = String(task.rule.status || 'all')
    if (ruleStatus === 'ongoing' && tvStatus === 'Ended') {
      await ctx.task.log(`${task.title} 已完结，规则「${task.rule.name}」只追更，跳过`)
      done += 1
      return null
    }
    if (ruleStatus === 'ended' && tvStatus && tvStatus !== 'Ended') {
      await ctx.task.log(`${task.title} 仍在连载，规则「${task.rule.name}」只处理完结剧，跳过`)
      done += 1
      return null
    }
    const seasons = candidateSeasons(tv, task.rule)
    const episodes = {}
    const skips = new Map()
    const errors = {}
    for (const season of seasons) {
      const key = `${Number(task.rule.proxyId || task.item.proxy_id || 0)}:${Number(task.tmdbId)}:${Number(season.season)}`
      if (knownKeys.has(key)) continue
      const cool = cooldown[key]
      if (cool && Number(cool.until || 0) > startedAt) continue
      const verdict = cachedVerdict(coverCache, key, season.episodes, startedAt, runSeq)
      // 还没开播的季不采信「已合并 / 库内无集」的旧结论，那些结论是按已播季推出来的。
      const futureSeason = isFutureAir(season)
      if (verdict && !(futureSeason && (verdict === 'merged' || verdict === 'empty' || verdict === 'removed'))) {
        skips.set(season.season, verdict)
        continue
      }
      // TMDB 还没给总集数（多为未播季）：缺集接口必须带 total_episodes，强查只会 400。
      // 记 pending 跳过，不记失败、不进冷却，等集数出来下一轮再判。
      if (!Number(season.episodes)) {
        skips.set(season.season, 'pending')
        continue
      }
      if (ctx.remaining() < 20000) break
      try {
        const memoKey = `${key}:${season.episodes}`
        if (!memo.has(memoKey)) {
          memo.set(memoKey, await missingEpisodes(ctx, task.tmdbId, season.season, season.episodes, task.rule.proxyId || task.item.proxy_id))
        }
        episodes[season.season] = memo.get(memoKey)
        const value = memo.get(memoKey)
        const covList = expandEpisodes(value && value.covered_episodes)
        const needList = expandEpisodes(value && value.needed_episodes)
        // 记「已收齐」缓存前：有入库集数、无待补集，且覆盖达到 TMDB 总集数；
        // 上游集数对齐抖动时可能空覆盖或只覆盖到前几集却报 complete，这种不缓存，留到下一轮重查。
        if (value && value.complete && isCoveredComplete(covList, needList, season.episodes)) {
          rememberVerdict(coverCache, key, season.episodes, 'complete', startedAt)
        }
      } catch (error) {
        errors[season.season] = String((error && error.message) || '')
      }
    }
    done += 1
    if (done % 20 === 1) await ctx.task.update({ done, message: task.title })
    return { ...task, tv, seasons, episodes, errors, skips }
  })

  // 第二遍：按顺序落账，建订阅、记历史、算统计。
  for (const loaded of reading) {
    if (!loaded) continue
    const { rule, item, tmdbId, tv, seasons, episodes: episodeMap, errors, series, skips } = loaded
    const displayTitle = tv.title || item.name
    for (const season of seasons) {
      if (stat.created >= config.maxPerRound) break
      if (ctx.remaining() < 30000) break
      const key = `${Number(rule.proxyId || item.proxy_id || 0)}:${Number(tmdbId)}:${Number(season.season)}`
      if (ownKeys.has(key)) {
        // 自己账本里已经订过这一季，不算「合并」，只是已在订阅。
        stat.subscribed += 1
        continue
      }
      if (knownKeys.has(key)) {
        stat.skipped += 1
        continue
      }
      const cool = cooldown[key]
      if (cool && Number(cool.until || 0) > startedAt) {
        stat.skipped += 1
        continue
      }
      if (errors[season.season]) {
        await ctx.task.log(`${displayTitle} ${seasonLabel(season.season)} 读取缺集失败：${errors[season.season]}`)
        stat.failed += 1
        cooldown[key] = { at: isoNow(), attempts: (Number(cool && cool.attempts) || 0) + 1, until: startedAt + config.cooldownDays * DAY_MS, title: displayTitle }
        continue
      }
      const skip = skips && skips.get(season.season)
      if (skip) {
        stat.checked += 1
        if (skip === 'merged') stat.merged += 1
        else stat.skipped += 1
        continue
      }
      const episodes = episodeMap[season.season]
      if (!episodes) continue
      stat.checked += 1
      // 还没开播的季先不订，页面上单独列出来，等开播之后再订。
      if (isFutureAir(season)) {
        stat.skipped += 1
        futureList.push(`${displayTitle} ${seasonLabel(season.season)}`)
        awaiting.push({
          tmdb_id: Number(tmdbId), title: displayTitle, season: Number(season.season),
          air: String(season.air_date || ''), poster_path: payloadPoster(tv, season),
        })
        continue
      }
      const covered = episodes.covered_episodes ? String(episodes.covered_episodes) : ''
      // 刚入库的剧 Emby 还没扫完集数，这时一集都没对上不能当缺集处理。
      if (!covered && isFreshItem(item, config.freshMinutes)) {
        stat.skipped += 1
        await ctx.task.log(`${displayTitle} 刚入库，等 Emby 扫完集数再看`)
        continue
      }
      const neededList = expandEpisodes(episodes.needed_episodes)
      if (!neededList.length) {
        stat.skipped += 1
        continue
      }
      // 整季一集都没对上：多半是 Emby 季号和 TMDB 不一致，或者这部剧在库里被拆成了两部。
      // 先看看库里是不是已经全收了，收齐了就不重复订阅。
      const seasonTotal = Number(season.episodes || 0)
      if (!covered && seasonTotal > 0 && neededList.length >= seasonTotal) {
        const hit = await findCoveredElsewhere(ctx, {
          tmdbId, season: season.season, total: seasonTotal,
          proxyId: rule.proxyId || item.proxy_id, displayTitle, series, budget: probeBudget,
          seasons: tv.seasons,
        })
        if (hit) {
          rememberVerdict(coverCache, key, seasonTotal, 'merged', startedAt)
          stat.merged += 1
          // 同一季已有「已合并」结论就不重复追加记录，避免每轮复查堆叠相同条目。
          if (!history.some((entry) => entry && entry.key === key && entry.action === 'merged')) {
            history = pushHistory(history, {
              at: isoNow(startedAt), key, title: displayTitle, season: Number(season.season),
              action: 'merged', label: '已合并', poster_path: payloadPoster(tv, season), rule: rule.name,
              note: `库里已有（Emby 第 ${hit.season} 季，${hit.frames} 集）`,
            })
          }
          await ctx.task.log(`库里已有 ${displayTitle} ${seasonLabel(season.season)}（Emby 记在第 ${hit.season} 季），跳过订阅`)
          continue
        }
        // 库里这部剧一集都没有：先区分是整剧被删，还是 Emby 只建了元数据空壳。
        const anyEpisode = await seriesHasAnyEpisode(ctx, tmdbId, tv.seasons, rule.proxyId || item.proxy_id, probeBudget)
        if (!anyEpisode) {
          const gone = config.dropWhenDeleted && !(await findSeriesByTmdb(ctx, tmdbId, rule.proxyId || item.proxy_id))
          if (gone) {
            rememberVerdict(coverCache, key, seasonTotal, 'removed', startedAt)
            stat.skipped += 1
            if (!history.some((entry) => entry && entry.key === key && ['dropped', 'removed'].includes(entry.action))) {
              history = pushHistory(history, {
                at: isoNow(startedAt), key, title: displayTitle, season: Number(season.season),
                action: 'dropped', label: '已移除', poster_path: payloadPoster(tv, season), rule: rule.name,
                note: '媒体库已删除这部剧',
              })
            }
            await ctx.task.log(`${displayTitle} 已不在媒体库，跳过订阅`)
          } else {
            rememberVerdict(coverCache, key, seasonTotal, 'empty', startedAt)
            stat.skipped += 1
            if (!history.some((entry) => entry && entry.key === key && entry.action === 'empty')) {
              history = pushHistory(history, {
                at: isoNow(startedAt), key, title: displayTitle, season: Number(season.season),
                action: 'empty', label: '库内无集', poster_path: payloadPoster(tv, season), rule: rule.name,
                note: '库里这部剧没有任何一集，跳过',
              })
            }
            await ctx.task.log(`库里没有 ${displayTitle} 的实际集数，跳过订阅`)
          }
          continue
        }
      }
      if (neededList.length < rule.minMissing) {
        stat.skipped += 1
        continue
      }
      try {
        const payload = {
          tmdb_id: Number(tmdbId),
          media_type: 'tv',
          title: displayTitle,
          year: tv.year || String(item.production_year || ''),
          season: Number(season.season),
          total_episodes: Number(season.episodes || 0),
          episode_scope_mode: 'follow',
          initial_covered_episodes: covered,
          initial_needed_episodes: episodesText(neededList),
          poster_path: String(season.poster || tv.poster || ''),
        }
        if (rule.proxyId || item.proxy_id) payload.proxy_id = Number(rule.proxyId || item.proxy_id)
        const created = await createIntent(ctx, payload)
        const poolId = created && created.id ? created.id : null
        const createdCov = expandEpisodes(covered).length
        const createdNeed = expandEpisodes(neededList).length
        const createdTotal = Number(season.episodes || 0)
        const createdReason = '库内 ' + createdCov + (createdTotal > 0 ? '/' + createdTotal : '') + ' 集，缺 ' + createdNeed + ' 集，达到规则阈值 ' + rule.minMissing
        const entry = {
          key,
          pool_id: poolId,
          title: displayTitle,
          season: Number(season.season),
          tmdb_id: Number(tmdbId),
          proxy_id: payload.proxy_id || 0,
          poster_path: payload.poster_path,
          poster_url: '',
          covered: covered,
          needed: episodesText(neededList),
          rule: rule.name,
          reason: createdReason,
          created_at: isoNow(startedAt),
          checked_at: isoNow(startedAt),
          air_date: String(season.air_date || ''),
          state: '进行中',
        }
        const old = subs.findIndex((sub) => sub && sub.key === key)
        if (old >= 0) subs[old] = entry
        else subs.push(entry)
        knownKeys.add(key)
        ownKeys.add(key)
        delete cooldown[key]
        history = pushHistory(history, {
          at: isoNow(startedAt), key, title: displayTitle, season: Number(season.season),
          action: 'created', label: '已订阅', poster_path: payload.poster_path, rule: rule.name,
          needed: entry.needed, note: createdReason,
        })
        stat.created += 1
        // 记录已提交过这一条；中断恢复统一按幂等续跑处理（见 lib/recover.js），不再挂人工核对。
        await ctx.task.checkpoint({ started: true, stage: 'commit', committed: true })
        points.push(`${displayTitle} ${seasonLabel(season.season)}：缺 ${entry.needed}（原因：${createdReason}）`)
        await ctx.task.log(`已订阅 ${displayTitle} ${seasonLabel(season.season)}（缺 ${entry.needed}）`)
        if (config.intervalMs > 0) await ctx.sleep(config.intervalMs)
      } catch (error) {
        const msg = String((error && error.message) || '')
        // 池里已经有别的插件建的同季订阅时，宿主会拒建，这种直接放过，不记失败。
        if (/409|already|exists|duplicate/i.test(msg)) {
          stat.skipped += 1
          await ctx.task.log(`${displayTitle} ${seasonLabel(season.season)} 已有订阅，跳过`)
          continue
        }
        stat.failed += 1
        cooldown[key] = { at: isoNow(), attempts: (Number(cool && cool.attempts) || 0) + 1, until: startedAt + config.cooldownDays * DAY_MS, title: displayTitle }
        history = pushHistory(history, {
          at: isoNow(startedAt), key, title: displayTitle, season: Number(season.season),
          action: 'failed', label: '失败', poster_path: payloadPoster(tv, season), rule: rule.name,
          error: String(error && error.message || '').slice(0, 120),
        })
        await ctx.task.log(`创建 ${displayTitle} ${seasonLabel(season.season)} 失败：${error.message}`)
      }
    }
    if (stat.created >= config.maxPerRound) break
  }
  if (stat.created >= config.maxPerRound) {
    await ctx.task.log(`本轮已达单轮上限 ${config.maxPerRound}，剩余留到下一轮`)
  }

  await ctx.storage.set(KEYS.subs, subs)
  await ctx.storage.set(KEYS.cooldown, cooldown)
  const unique = []
  const seenKey = new Set()
  subs.forEach((sub) => {
    if (!sub || !sub.key || seenKey.has(sub.key)) return
    seenKey.add(sub.key)
    unique.push(sub)
  })
  subs.length = 0
  unique.forEach((sub) => subs.push(sub))
  await ctx.storage.set(KEYS.history, history)
  await saveTmdbCache(ctx, tmdbCache)
  await saveCoverCache(ctx, coverCache)
  await saveLastRun(ctx, { at: isoNow(startedAt), trigger, ...stat, duration_ms: Date.now() - startedAt })

  try { await ctx.storage.set(KEYS.libNames, Array.from(libNames).slice(0, 400)) } catch (error) { await ctx.task.log(`保存库内剧名失败：${error.message}`) }
  try { await ctx.storage.set(KEYS.awaiting, awaiting.slice(0, 80)) } catch (error) { await ctx.task.log(`保存未播出清单失败：${error.message}`) }
  const changed = (stat.created || stat.merged || stat.failed)
  if (changed) await ctx.task.log(`本轮有 ${changed} 处变更`)
  if (config.afterScanAudit !== false) {
    // 扫完立刻核对一遍：新订阅马上同步集数、失效订阅马上撤掉。
    try {
      const audit = await import('./audit.js')
      await ctx.task.log('扫描完成，立即核对订阅')
      await audit.run(ctx, { inner: true })
    } catch (error) {
      await ctx.task.log(`扫描后核对失败：${error.message}`)
    }
  }
  return stat
}

function isFreshItem(item, minutes) {
  const limit = Number(minutes)
  if (!Number.isFinite(limit) || limit <= 0) return false
  const created = Date.parse(String((item && item.date_created) || ''))
  if (!Number.isFinite(created)) return false
  return Date.now() - created < limit * 60 * 1000
}

function isFutureAir(season) {
  const air = String(season && season.air_date || '')
  // 没有开播日期的季也算没开播，等它有了确切日期再说。
  if (!air) return true
  return air > todayYmd()
}

function todayYmd() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return String(now.getFullYear()) + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate())
}

function tmdbOf(item) {
  const ids = item && item.provider_ids
  if (!ids) return 0
  const value = ids.Tmdb || ids.tmdb || ids.TmdbId
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : 0
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

function payloadPoster(tv, season) {
  return String((season && season.poster) || (tv && tv.poster) || '')
}

async function saveLastRun(ctx, payload) {
  try { await ctx.storage.set(KEYS.lastRun, payload) } catch (error) { await ctx.task.log(`记录运行摘要失败：${error.message}`) }
}

export async function recover(ctx, checkpoint) {
  return classifyCheckpoint(checkpoint)
}

export const defaults = DEFAULT_CONFIG
