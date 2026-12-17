import { KEYS, normalizeConfig, expandEpisodes, episodesText, seasonLabel, poolKey, isoNow, pushHistory, importLegacyLedger, LOST_COOLDOWN_MS, isCoveredComplete } from './lib/state.js'
import { missingEpisodes, listSeries, isSeriesInLibrary, tvSeasons, findSeriesByTmdb } from './lib/emby.js'
import { listPool, patchEpisodes, deleteIntent } from './lib/pool.js'
import { loadTmdbCache, saveTmdbCache, tvSeasonsCached } from './lib/tmdbcache.js'
import { acquireScanLock, releaseScanLock } from './lib/scanlock.js'
import { classifyCheckpoint } from './lib/recover.js'

const MAX_CHECK = 40
const seasonTotalCache = new Map()

export async function run(ctx, input) {
  // 扫描内联触发的核对已经持有扫描锁，不再重复抢；只有定时的独立核对才抢同一把锁。
  const inner = Boolean(input && input.inner)
  if (inner) return runInner(ctx, input)
  const lockOwner = `audit:${ctx.task.id || ''}`
  const lock = await acquireScanLock(ctx, lockOwner)
  if (lock.locked) {
    await ctx.task.log('扫描/核对仍在进行，本轮核对跳过')
    return { skipped: 'busy' }
  }
  try {
    await ctx.task.checkpoint({ started: true, stage: 'audit' })
    const stat = await runInner(ctx, input)
    await ctx.task.checkpoint({ done: true, result: stat })
    return stat
  } finally {
    await releaseScanLock(ctx, lockOwner)
  }
}

async function runInner(ctx, input) {
  const manual = Boolean(input && input.manual)
  const config = normalizeConfig(await ctx.storage.get(KEYS.config))
  if (!manual && !config.checkLedger) {
    await ctx.task.log('订阅核对已关闭，跳过本轮')
    return { skipped: 'audit_off' }
  }

  const storedHistory = await ctx.storage.get(KEYS.history)
  let history = Array.isArray(storedHistory) ? storedHistory : []
  // 记录定时清理：超过保留天数或超出条数上限的旧记录，每轮核对时顺手删掉。
  const pruned = pruneHistory(history, config)
  if (pruned.removed > 0) {
    history = pruned.list
    await ctx.storage.set(KEYS.history, history)
    try {
      await ctx.storage.set(KEYS.lastPrune, { at: isoNow(), removed: pruned.removed, kept: history.length, days: config.historyDays, max: config.historyMax })
    } catch (error) { await ctx.task.log(`记录清理时间写入失败：${error.message}`) }
    await ctx.task.log(`记录清理：删除 ${pruned.removed} 条，保留 ${history.length} 条（${config.historyDays} 天内，最多 ${config.historyMax} 条）`)
  }

  // 一次性复核历史：把池丢失后误标「已移除」的完结季改回「完结」。
  // 放在账本为空的提前返回之前，空账本也要能修旧记录。
  history = await reconcileHistory(ctx, history, config)

  const storedSubs = await ctx.storage.get(KEYS.subs)
  const subs = Array.isArray(storedSubs) ? storedSubs : []
  const cooldown = asObject(await ctx.storage.get(KEYS.cooldown))
  const legacyImported = importLegacyLedger(await ctx.storage.get(KEYS.legacyLedger))

  let pool = []
  try {
    pool = await listPool(ctx, 'tv')
  } catch (error) {
    await ctx.task.log(`读取订阅池失败：${error.message}`)
    return { error: 'pool_unavailable' }
  }
  if (!pool.length) {
    // 订阅池这次返回空，多半是接口抽风，不能据此判定订阅都没了。
    await ctx.task.log('订阅池返回为空，本轮跳过核对')
    return { skipped: 'pool_empty' }
  }
  const poolByKey = new Map(pool.map((item) => [poolKey(item), item]))

  // 接管宿主订阅池里账本外的条目：读回账本，纳入本轮集数校正、补齐撤订与下架收尾。
  // 不区分订阅 kind；没有 TMDB 标识的条目无法按季核对，跳过。
  const ledgerKeys = new Set(subs.map((sub) => sub.key))
  let importedExternal = 0
  for (const item of pool) {
    const key = poolKey(item)
    if (ledgerKeys.has(key)) continue
    const tmdbId = Number(item.tmdb_id || 0)
    if (!tmdbId) continue
    const needed = String(item.needed_episodes || '')
    const entry = {
      key,
      pool_id: item.id || null,
      title: String(item.title || ''),
      season: Number(item.season || 0),
      tmdb_id: tmdbId,
      proxy_id: Number(item.proxy_id || 0),
      poster_path: String(item.poster_path || ''),
      poster_url: '',
      covered: String(item.covered_episodes || ''),
      needed,
      rule: '外部订阅',
      reason: '从宿主订阅池接管',
      created_at: isoNow(),
      checked_at: isoNow(),
      air_date: '',
      state: needed ? '进行中' : '已齐全',
      external: true,
    }
    subs.push(entry)
    ledgerKeys.add(key)
    importedExternal += 1
    history = pushHistory(history, {
      at: isoNow(), key, title: entry.title, season: entry.season, poster_path: entry.poster_path,
      action: 'merged', label: '已接管', rule: '外部订阅', note: '从宿主订阅池读回并纳入核对',
    })
  }
  if (importedExternal) {
    await ctx.task.log(`接管宿主订阅池外部条目 ${importedExternal} 条`)
  }

  // 账本仍为空时再接管 1.0.x 旧账本；两者都没有就结束本轮。
  if (!subs.length) {
    if (!legacyImported.length) {
      await ctx.storage.set(KEYS.history, history)
      return { checked: 0, dropped: 0, updated: 0 }
    }
    subs.push(...legacyImported)
    await ctx.storage.set(KEYS.subs, subs)
    await ctx.task.log(`已接管旧账本 ${legacyImported.length} 条订阅`)
  }

  // 媒体库里删掉的剧，未播出清单也要跟着消失。
  const storedAwaiting = await ctx.storage.get(KEYS.awaiting)
  const awaitingList = Array.isArray(storedAwaiting) ? storedAwaiting : []
  if (awaitingList.length) {
    try {
      const items = await listSeries(ctx, { libraryIds: [], proxyId: 0 }, 200)
      if (items.length) {
        const alive = awaitingList.filter((entry) => entry && hasSeriesNamed(items, entry.title))
        if (alive.length !== awaitingList.length) {
          await ctx.storage.set(KEYS.awaiting, alive)
          await ctx.task.log(`未播出清单移除 ${awaitingList.length - alive.length} 条（剧已不在媒体库）`)
        }
        const storedNames = await ctx.storage.get(KEYS.libNames)
        const nameList = Array.isArray(storedNames) ? storedNames : []
        if (nameList.length) {
          const liveNames = nameList.filter((name) => hasSeriesNamed(items, name))
          if (liveNames.length !== nameList.length) {
            await ctx.storage.set(KEYS.libNames, liveNames)
            await ctx.task.log(`库内剧名清单移除 ${nameList.length - liveNames.length} 个（已不在媒体库）`)
          }
        }
      }
    } catch (error) {
      await ctx.task.log(`清理未播出清单失败：${error.message}`)
    }
  }

  const kept = []
  const processed = new Set()
  const stat = { checked: 0, dropped: 0, updated: 0, future: 0 }
  const tmdbCache = await loadTmdbCache(ctx)
  const touched = []

  await ctx.task.update({ stage: '核对订阅', total: subs.length, done: 0 })

  for (const sub of subs) {
    if (stat.checked >= MAX_CHECK) continue
    if (ctx.remaining() < 15000) continue
    processed.add(sub.key)
    stat.checked += 1
    await ctx.task.update({ done: stat.checked, message: `${sub.title || ''} ${seasonLabel(sub.season)}` })

    const item = poolByKey.get(sub.key)
    if (!item) {
      // 订阅池里找不到这条：先回查是不是已经完结，避免把完结季误标成「已移除」。
      const complete = await isCompleteSeason(ctx, sub.tmdb_id, sub.season, sub.proxy_id, sub.total_episodes || sub.total || 0)
      stat.dropped += 1
      const latestSame = history.find((entry) => entry && entry.key === sub.key)
      if (complete) {
        // 同一季最近已有完结记录就不重复追加。
        if (!latestSame || latestSame.action !== 'complete') {
          history = pushHistory(history, {
            at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path,
            action: 'complete', label: '完结', rule: sub.rule, note: '本季已完结',
          })
        }
        touched.push(`${sub.title} ${seasonLabel(sub.season)} 已完结，订阅已撤（原因：本季已完结）`)
      } else {
        // 池里找不到：再回查这部剧是否已被媒体库删除，区分真实下架与订阅池丢失。
        const gone = config.dropWhenDeleted && await seriesGone(ctx, sub)
        const note = gone ? '媒体库已删除这部剧' : '宿主订阅池里已不存在'
        history = pushHistory(history, {
          at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path,
          action: 'dropped', label: '已移除', rule: sub.rule, note,
        })
        if (!gone) {
          // 剧还在库里、只是订阅被宿主撤掉：记一道短冷却，避免下一轮扫描马上又重建刷屏。
          cooldown[sub.key] = {
            at: isoNow(), title: sub.title, reason: 'pool_lost',
            until: Date.now() + LOST_COOLDOWN_MS,
          }
          touched.push(`${sub.title} ${seasonLabel(sub.season)} 已被移除（原因：宿主订阅池里已不存在，冷却 1 天内不再重建）`)
        } else {
          touched.push(`${sub.title} ${seasonLabel(sub.season)} 已不在媒体库，订阅撤掉（原因：媒体库已删除这部剧）`)
        }
      }
      continue
    }

    let episodes = null
    try {
      episodes = await missingEpisodes(ctx, sub.tmdb_id, sub.season, item.total_episodes_known || 0, sub.proxy_id)
    } catch (error) {
      await ctx.task.log(`${sub.title} ${seasonLabel(sub.season)} 读取缺集失败：${error.message}`)
      kept.push(sub)
      continue
    }
    const covered = String((episodes && episodes.covered_episodes) || '')
    const neededList = expandEpisodes(episodes && episodes.needed_episodes)
    const needed = episodesText(neededList)
    const total = Number((episodes && episodes.total_episodes) || item.total_episodes_known || 0)
    const future = await isFutureSeason(ctx, tmdbCache, sub)

    if (isCoveredComplete(expandEpisodes(covered), neededList, total)) {
      // 这一季已经补齐了，订阅没意义，直接撤掉。
      try {
        await deleteIntent(ctx, item.id || sub.pool_id)
        stat.dropped += 1
        history = pushHistory(history, {
          at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path,
          action: 'complete', label: '完结', rule: sub.rule, note: '本季已完结',
        })
        touched.push(`${sub.title} ${seasonLabel(sub.season)} 已完结，订阅撤掉（原因：本季已完结）`)
        continue
      } catch (error) {
        await ctx.task.log(`撤掉订阅失败：${error.message}`)
      }
    }

    if (!covered) {
      // 一集都没对上：先确认这部剧还在库里，不在就直接撤订阅。
      if (config.dropWhenDeleted && await seriesGone(ctx, sub)) {
        try {
          await deleteIntent(ctx, item.id || sub.pool_id)
          stat.dropped += 1
          history = pushHistory(history, {
            at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path,
            action: 'dropped', label: '已移除', rule: sub.rule, note: '媒体库已删除这部剧',
          })
          touched.push(`${sub.title} ${seasonLabel(sub.season)} 已不在媒体库，订阅撤掉（原因：媒体库已删除这部剧）`)
          continue
        } catch (error) {
          await ctx.task.log(`取消订阅失败：${error.message}`)
        }
      }
    }

    if (total === 0 && !covered) {
      // 这一季在 Emby 里已经完全没有了：可能是剧被删。
      if (config.dropWhenDeleted && await seriesGone(ctx, sub)) {
        try {
          await deleteIntent(ctx, item.id || sub.pool_id)
          stat.dropped += 1
          history = pushHistory(history, {
            at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path,
            action: 'dropped', label: '已移除', rule: sub.rule, note: '剧集已不在媒体库',
          })
          touched.push(`${sub.title} ${seasonLabel(sub.season)} 剧集已删除，订阅已取消（原因：库里该季一集不剩）`)
          continue
        } catch (error) {
          await ctx.task.log(`取消订阅失败：${error.message}`)
        }
      }
    }

    const poolCovered = canonEpisodes(item.covered_episodes, total)
    const poolNeeded = canonEpisodes(item.needed_episodes, total)
    if (canonEpisodes(covered, total) !== poolCovered || canonEpisodes(needed, total) !== poolNeeded) {
      try {
        await patchEpisodes(ctx, item.id, { covered_episodes: covered, needed_episodes: needed, total_episodes: total })
        if (future) {
          // 未开播的季照样核对、照样把集数写回池子，但不进通知、不进记录。
          stat.future += 1
        } else {
          stat.updated += 1
          const covCount = expandEpisodes(covered).length
          const needCount = expandEpisodes(needed).length
          const prevCount = expandEpisodes(sub.covered).length
          const added = covCount - prevCount
          let moveReason = `新入库 ${added} 集，现入库 ${covCount} 集、缺 ${needCount} 集`
          if (added < 0) moveReason = `库里少了 ${-added} 集，现入库 ${covCount} 集、缺 ${needCount} 集`
          else if (added === 0) moveReason = `集数校正，现入库 ${covCount} 集、缺 ${needCount} 集`
          const moved = `${sub.title} ${seasonLabel(sub.season)}：已更新（原因：${moveReason}）`
          touched.push(moved)
          history = pushHistory(history, {
            at: isoNow(), key: sub.key, title: sub.title, season: sub.season, poster_path: sub.poster_path || String(item.poster_path || ''),
            action: 'updated', label: '已更新', rule: sub.rule,
            note: `已入库 ${covCount} 集，缺 ${needCount} 集`,
          })
        }
      } catch (error) {
        await ctx.task.log(`更新集数失败：${error.message}`)
      }
    }

    kept.push(Object.assign({}, sub, {
      pool_id: item.id || sub.pool_id,
      covered,
      needed,
      checked_at: isoNow(),
      state: needed ? '进行中' : '已齐全',
      poster_path: sub.poster_path || String(item.poster_path || ''),
    }))
  }

  subs.forEach((sub) => { if (!processed.has(sub.key)) kept.push(sub) })
  await ctx.storage.set(KEYS.subs, dedupeByKey(kept))
  await ctx.storage.set(KEYS.cooldown, cooldown)
  await ctx.storage.set(KEYS.history, history)
  await saveTmdbCache(ctx, tmdbCache)

  return stat
}

function buildAuditBody(stat, touched) {
  const lines = []
  lines.push('取消 ' + stat.dropped + ' 条 · 更新 ' + stat.updated + ' 条')
  if (touched.length) {
    lines.push('')
    lines.push('**本轮变更**')
    touched.forEach((item) => lines.push('- ' + item))
  }
  return lines.join('\n')
}

function pruneHistory(list, config) {
  const source = Array.isArray(list) ? list : []
  const days = Number(config && config.historyDays)
  const max = Number(config && config.historyMax)
  let kept = source
  if (Number.isFinite(days) && days > 0) {
    const cutoff = Date.now() - days * 86400000
    kept = kept.filter((entry) => {
      const at = Date.parse(String((entry && entry.at) || ''))
      return !Number.isFinite(at) || at >= cutoff
    })
  }
  // 同一季同一结论只留最新一条：历史按时间倒序（头部最新），折叠复查堆叠出来的重复记录。
  const seenConclusion = new Set()
  kept = kept.filter((entry) => {
    if (!entry || !entry.key) return true
    const k = `${entry.key}::${entry.action}`
    if (seenConclusion.has(k)) return false
    seenConclusion.add(k)
    return true
  })
  if (Number.isFinite(max) && max > 0) kept = kept.slice(0, max)
  return { list: kept, removed: source.length - kept.length }
}

function dedupeByKey(list) {
  const map = new Map()
  list.forEach((item) => { if (item && item.key) map.set(item.key, item) })
  return Array.from(map.values())
}

function todayYmd() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// 这一季还没开播（或压根没有开播日期）就只核对，不打扰。
async function isFutureSeason(ctx, cache, sub) {
  try {
    const data = await tvSeasonsCached(ctx, cache, sub.tmdb_id)
    const seasons = (data && data.seasons) || []
    const season = seasons.find((item) => Number(item.season_number) === Number(sub.season))
    if (!season) return false
    const air = String(season.air_date || '')
    if (!air) return true
    return air > todayYmd()
  } catch (error) {
    return false
  }
}

function cleanName(value) {
  return String(value || '').replace(/[\s·:：\-—_、,，。．.！!？?（）()【】\[\]]/g, '').toLowerCase()
}

// 媒体库里有没有同名的剧。优先精确匹配；短名不做包含匹配，
// 避免「昆仑神宫」这类带相同字的剧被误判成「宫」还在库里。
function hasSeriesNamed(items, title) {
  const target = cleanName(title)
  if (!target) return false
  return (items || []).some((item) => {
    const name = cleanName(item && item.name)
    if (!name) return false
    if (name === target) return true
    // 任一名字短于 2 字（单字名）时不做包含匹配，只认精确同名。
    if (target.length < 2 || name.length < 2) return false
    return name.indexOf(target) >= 0 || target.indexOf(name) >= 0
  })
}

// 把 'all' / '1-145' / '1,3,5' 统一成同一种写法，方便判断有没有真变化。
function canonEpisodes(value, total) {
  const text = String(value || '').trim()
  if (!text) return ''
  const source = text === 'all' ? (total > 0 ? `1-${total}` : '') : text
  if (!source) return ''
  return episodesText(expandEpisodes(source))
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {}
}

// 从账本 key（proxy:tmdb:season）反解出实例、TMDB ID 和季号。
function parseKey(key) {
  const parts = String(key || '').split(':')
  return {
    proxyId: Number(parts[0] || 0) || 0,
    tmdbId: Number(parts[1] || 0) || 0,
    season: Number(parts[2] || 0) || 0,
  }
}

// 账本/历史条目没存总集数时，从 TMDB 季信息反查，单轮内缓存。
async function lookupSeasonTotal(ctx, tmdbId, season) {
  const cacheKey = `${tmdbId}:${season}`
  if (seasonTotalCache.has(cacheKey)) return seasonTotalCache.get(cacheKey)
  let total = 0
  try {
    const tv = await tvSeasons(ctx, tmdbId)
    const match = (tv.seasons || []).find((s) => Number(s.season) === Number(season))
    total = Number(match && match.episodes) || 0
  } catch (error) {
    await ctx.task.log(`查询 TMDB 季集数失败：${error.message}`)
  }
  seasonTotalCache.set(cacheKey, total)
  return total
}

// 回查 Emby/TMDB：这一季是否已补齐（有入库集数、无待补集、总集数已知）。
async function isCompleteSeason(ctx, tmdbId, season, proxyId, totalHint = 0) {
  if (!tmdbId) return false
  let total = Number(totalHint) || 0
  if (total <= 0) total = await lookupSeasonTotal(ctx, tmdbId, season)
  if (total <= 0) return false
  try {
    const episodes = await missingEpisodes(ctx, tmdbId, season, total, proxyId)
    if (episodes && episodes.complete === true) return true
    const covered = String((episodes && episodes.covered_episodes) || '')
    const needed = expandEpisodes(episodes && episodes.needed_episodes)
    return isCoveredComplete(expandEpisodes(covered), needed, total)
  } catch (error) {
    await ctx.task.log(`复核完结状态失败：TMDB ${tmdbId} S${season}：${error.message}`)
    return false
  }
}

// 复核历史记录：订阅池丢失后被误标的条目——已完结的季改回「完结」；
// 整部剧已被媒体库删除的，备注改为「媒体库已删除这部剧」。
async function reconcileHistory(ctx, history, config) {
  const list = Array.isArray(history) ? history : []
  const RECONSIDER = ['dropped', 'removed', 'pruned', 'empty']
  let checked = 0
  const cap = 40
  for (const entry of list) {
    if (checked >= cap) break
    if (!entry || !RECONSIDER.includes(entry.action)) continue
    const { proxyId, tmdbId, season } = parseKey(entry.key)
    if (!tmdbId) continue
    checked += 1
    const ghost = { title: entry.title, tmdb_id: tmdbId, proxy_id: proxyId, season }
    // 池丢失类记录先回查完结；「库内无集」是扫描结论，不做完结复核。
    if (entry.action !== 'empty' && await isCompleteSeason(ctx, tmdbId, season, proxyId, entry.total_episodes || entry.total || 0)) {
      entry.action = 'complete'
      entry.label = '完结'
      entry.note = '本季已完结'
      continue
    }
    if (config.dropWhenDeleted && await seriesGone(ctx, ghost)) {
      entry.action = 'dropped'
      entry.label = '已移除'
      entry.note = '媒体库已删除这部剧'
    }
  }
  return list
}

async function seriesGone(ctx, sub) {
  try {
    // 带 TMDB id 的条目只按 TMDB 精确匹配：库里同名的另一部剧不算这部还在，
    // 精确找不到即视为已从媒体库删除。按名字兜底仅用于没挂 tmdb 标识的条目。
    if (sub.tmdb_id) {
      const hit = await findSeriesByTmdb(ctx, sub.tmdb_id, sub.proxy_id)
      return !hit
    }
    const items = await listSeries(ctx, { libraryIds: [], proxyId: sub.proxy_id }, 200)
    if (hasSeriesNamed(items, sub.title)) return false
    const query = `type=Series&limit=20&q=${encodeURIComponent(String(sub.title || ''))}`
    const page = await ctx.api.get(`/api/plugin-host/emby/items?${query}${sub.proxy_id ? `&proxy_id=${sub.proxy_id}` : ''}`)
    const items2 = Array.isArray(page && page.items) ? page.items : []
    return !hasSeriesNamed(items2, sub.title)
  } catch (error) {
    await ctx.task.log(`核对剧集是否存在失败：${error.message}`)
    return false
  }
}

export async function recover(ctx, checkpoint) {
  // 与扫描/监听/事件同一口径：重跑幂等（撤订/改集覆盖或幂等删除），未确认完成一律续跑，不挂待核对锁。
  return classifyCheckpoint(checkpoint)
}

