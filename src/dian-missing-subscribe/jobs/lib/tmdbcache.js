// TMDB 剧集详情缓存：一小时内重复扫描不用再打一次 TMDB。
import { KEYS } from './state.js'
import { tvSeasons } from './emby.js'

const CACHE_KEY = 'tmdb_cache_v2'
const TTL_ONGOING = 2 * 60 * 60 * 1000 // 在播/连载剧：集数更新快，短缓存，避免陈旧总集数把缺集判成收齐
const TTL_ENDED = 24 * 60 * 60 * 1000 // 完结/取消剧：集数稳定，长缓存
const MAX_ENTRIES = 900

function isEndedStatus(status) {
  const s = String(status || '').toLowerCase()
  return s === 'ended' || s === 'canceled' || s === 'cancelled'
}

export async function loadTmdbCache(ctx) {
  try {
    const raw = await ctx.storage.get(CACHE_KEY)
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw
  } catch (error) { /* 缓存坏了就当没有 */ }
  return {}
}

export async function tvSeasonsCached(ctx, cache, tmdbId) {
  const key = String(tmdbId)
  const hit = cache[key]
  const now = Date.now()
  if (hit && hit.at && hit.data) {
    const ttl = isEndedStatus(hit.data.status) ? TTL_ENDED : TTL_ONGOING
    if (now - Number(hit.at) < ttl) return hit.data
  }
  const data = await tvSeasons(ctx, tmdbId)
  cache[key] = { at: now, data }
  return data
}

export async function saveTmdbCache(ctx, cache) {
  const keys = Object.keys(cache)
  if (keys.length > MAX_ENTRIES) {
    const sorted = keys.sort((a, b) => Number(cache[a].at || 0) - Number(cache[b].at || 0))
    for (const key of sorted.slice(0, keys.length - MAX_ENTRIES)) delete cache[key]
  }
  try { await ctx.storage.set(CACHE_KEY, cache) } catch (error) { /* 写缓存失败不影响主流程 */ }
}

export const TMDB_CACHE_KEY = CACHE_KEY
export { KEYS }
