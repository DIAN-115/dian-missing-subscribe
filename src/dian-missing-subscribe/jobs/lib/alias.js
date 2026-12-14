// 季号错位 / 剧被拆成两部时的「库里其实已经有了」判断。
// 只有整季一集都没对上时才去探测，避免无谓请求。
import { expandEpisodes } from './state.js'
import { missingEpisodes } from './emby.js'

const PROBE_SEASONS = [1, 2, 3, 4, 5]

export function createProbeBudget(limit = 60) {
  return { left: limit, cache: new Map() }
}

export function tmdbIdOf(item) {
  const ids = (item && item.provider_ids) || {}
  const value = ids.Tmdb || ids.tmdb || ids.TmdbId
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? num : 0
}

// 这部剧在库里到底有没有一集（有些条目只是 Emby 建的元数据空壳）。
export async function seriesHasAnyEpisode(ctx, tmdbId, seasons, proxyId, budget) {
  const list = Array.isArray(seasons) ? seasons : []
  for (const season of list) {
    const total = Number(season.episodes || 0)
    if (total <= 0) continue
    if (!budget || budget.left <= 0) return true
    budget.left -= 1
    let result
    try {
      result = await missingEpisodes(ctx, tmdbId, season.season, total, proxyId)
    } catch (error) {
      continue
    }
    const covered = expandEpisodes(result && result.covered_episodes)
    if (covered.length > 0) return true
  }
  return false
}

export async function findCoveredElsewhere(ctx, options) {
  const { tmdbId, season, total, proxyId } = options
  // TMDB 已经登记过的季，它自己的集就是它自己的，不能拿来当「本季已存在」的证据。
  const knownSeasons = new Set()
  ;(Array.isArray(options.seasons) ? options.seasons : []).forEach((entry) => {
    const num = Number(entry && entry.season)
    if (Number.isFinite(num)) knownSeasons.add(num)
  })
  if (!options.budget || options.budget.left <= 0) return null
  const totalNum = Number(total || 0)
  if (totalNum <= 0) return null
  const cacheKey = `${Number(tmdbId)}:${totalNum}`
  if (options.budget.cache.has(cacheKey)) return options.budget.cache.get(cacheKey)

  // 只认同一部剧（同 TMDB id）在别的季号下已收齐；名字前缀相近的衍生剧、同名剧不算同一部，
  // 不能拿它某季的集数证明本剧这一季已在库（跨剧、跨季证据一律不采信）。
  const ownId = Number(tmdbId)

  for (const probeSeason of PROBE_SEASONS) {
    if (probeSeason === Number(season)) continue
    if (knownSeasons.has(probeSeason)) continue
    if (options.budget.left <= 0) break
    options.budget.left -= 1
    let result
    try {
      result = await missingEpisodes(ctx, ownId, probeSeason, totalNum, proxyId)
    } catch (error) {
      continue
    }
    const covered = expandEpisodes(result && result.covered_episodes)
    if (covered.length >= totalNum) {
      const hit = { tmdb_id: ownId, season: probeSeason, frames: covered.length }
      options.budget.cache.set(cacheKey, hit)
      return hit
    }
  }
  options.budget.cache.set(cacheKey, null)
  return null
}
