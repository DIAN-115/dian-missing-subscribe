// 「这一季查过了」的短期记忆。
// kind: complete=库里已收全、merged=库里别处已有、empty=库里没有实际集数。
// 12 小时内同集数不再重复查 Emby；到期后按哈希分三批轮转复查，避免某一轮突然全量重扫。
const CACHE_KEY = 'cover_cache'
const TTL_MS = 12 * 60 * 60 * 1000
const MAX_ENTRIES = 3000
const SHARDS = 3

function hashOf(text) {
  let sum = 0
  const str = String(text)
  for (let i = 0; i < str.length; i += 1) sum = (sum * 31 + str.charCodeAt(i)) % 100003
  return sum
}

export async function loadCoverCache(ctx) {
  try {
    const raw = await ctx.storage.get(CACHE_KEY)
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw
  } catch (error) { /* 当没有 */ }
  return {}
}

// 返回可直接复用的结论（不再查 Emby），没有则返回 null。
export function cachedVerdict(cache, key, total, now, runSeq) {
  const hit = cache[String(key)]
  if (!hit) return null
  if (Number(hit.total) !== Number(total)) return null
  const kind = hit.kind || (hit.complete ? 'complete' : null)
  const age = now - Number(hit.at || 0)
  if (age < TTL_MS) return kind
  // 过期：按哈希分片轮到本轮的才复查，其余的先用旧结论。
  if (hashOf(key) % SHARDS !== Number(runSeq) % SHARDS) return kind
  return null
}

export function rememberVerdict(cache, key, total, kind, now) {
  cache[String(key)] = { total: Number(total), at: now, kind, complete: kind === 'complete' }
}

export async function saveCoverCache(ctx, cache) {
  const keys = Object.keys(cache)
  if (keys.length > MAX_ENTRIES) {
    const sorted = keys.sort((a, b) => Number(cache[a].at || 0) - Number(cache[b].at || 0))
    for (const key of sorted.slice(0, keys.length - MAX_ENTRIES)) delete cache[key]
  }
  try { await ctx.storage.set(CACHE_KEY, cache) } catch (error) { /* 写缓存失败不影响主流程 */ }
}
