// 共享常量与纯函数：集数串解析、时间格式化、存储键名。
// 订阅被宿主撤订、池里丢失但剧仍在库：短期内不再反复重建，固定冷却 1 天。
export const LOST_COOLDOWN_MS = 24 * 60 * 60 * 1000

export const KEYS = {
  config: 'config',
  rules: 'rules',
  subs: 'subs',
  cooldown: 'cooldown',
  history: 'history',
  lastRun: 'last_run',
  legacyLedger: 'ledger',
  legacyIgnored: 'ignored',
  awaiting: 'awaiting',
  libNames: 'lib_names',
  lastPrune: 'last_prune',
}

export const DEFAULT_CONFIG = {
  autoRun: true,
  checkLedger: true,
  maxPerRound: 20,
  cooldownDays: 7,
  intervalMs: 1500,
  dropWhenDeleted: true,
  freshMinutes: 60,
  historyDays: 30,
  historyMax: 300,
  afterScanAudit: true,
}

// 1.0.x 的设置用的是下划线命名，读进来时按语义搬运。
const LEGACY_CONFIG = {
  auto_enabled: 'autoRun',
  check_ledger: 'checkLedger',
  max_per_run: 'maxPerRound',
  cooldown_days: 'cooldownDays',
  throttle_ms: 'intervalMs',
  drop_on_series_removed: 'dropWhenDeleted',
}

export function normalizeConfig(raw, legacy) {
  const base = Object.assign({}, DEFAULT_CONFIG)
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const mapped = {}
    Object.keys(LEGACY_CONFIG).forEach((key) => {
      if (raw[key] !== undefined) mapped[LEGACY_CONFIG[key]] = raw[key]
    })
    Object.assign(base, pickNumbers(Object.assign(mapped, raw)))
  }
  if (legacy && typeof legacy === 'object') {
    if (typeof legacy.autoRun === 'boolean') base.autoRun = legacy.autoRun
        if (typeof legacy.dropWhenDeleted === 'boolean') base.dropWhenDeleted = legacy.dropWhenDeleted
  }
  base.maxPerRound = clampInt(base.maxPerRound, 1, 100, DEFAULT_CONFIG.maxPerRound)
  base.cooldownDays = clampInt(base.cooldownDays, 0, 90, DEFAULT_CONFIG.cooldownDays)
  base.intervalMs = clampInt(base.intervalMs, 0, 10000, DEFAULT_CONFIG.intervalMs)
  base.freshMinutes = clampInt(base.freshMinutes, 0, 1440, DEFAULT_CONFIG.freshMinutes)
  base.historyDays = clampInt(base.historyDays, 0, 365, DEFAULT_CONFIG.historyDays)
  base.historyMax = clampInt(base.historyMax, 20, 2000, DEFAULT_CONFIG.historyMax)
  return base
}

function pickNumbers(raw) {
  const out = {}
  const copy = ['autoRun', 'checkLedger', 'dropWhenDeleted', 'afterScanAudit']
  copy.forEach((key) => {
    if (typeof raw[key] === 'boolean') out[key] = raw[key]
  })
  if (typeof raw.maxPerRound === 'number') out.maxPerRound = raw.maxPerRound
  if (typeof raw.cooldownDays === 'number') out.cooldownDays = raw.cooldownDays
  if (typeof raw.intervalMs === 'number') out.intervalMs = raw.intervalMs
  if (typeof raw.freshMinutes === 'number') out.freshMinutes = raw.freshMinutes
  if (typeof raw.historyDays === 'number') out.historyDays = raw.historyDays
  if (typeof raw.historyMax === 'number') out.historyMax = raw.historyMax
    return out
}

export function clampInt(value, min, max, fallback) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, Math.round(number)))
}

export function normalizeRules(raw) {
  if (!Array.isArray(raw)) return []
  return raw.map((item, index) => normalizeRule(item, index)).filter(Boolean)
}

export function normalizeRule(item, index) {
  if (!item || typeof item !== 'object') return null
  const name = String(item.name || item.title || '').trim() || `规则 ${index + 1}`
  return {
    id: String(item.id || `rule_${index}_${Math.random().toString(36).slice(2, 8)}`),
    name,
    enabled: item.enabled !== false,
    proxyId: Number(item.proxyId || item.proxy_id || 0) || 0,
    libraryIds: Array.isArray(item.libraryIds) ? item.libraryIds.map(String) : [],
    include: toList(item.include || item.keywords || ''),
    exclude: toList(item.exclude || ''),
    seasons: String(item.seasons || '').trim(),
    minMissing: clampInt(item.minMissing || 1, 1, 50, 1),
    status: ['all', 'ongoing', 'ended'].includes(String(item.status || 'all')) ? String(item.status || 'all') : 'all',
    special: item.special === true,
  }
}

export function toList(value) {
  if (Array.isArray(value)) return value.map((text) => String(text).trim()).filter(Boolean)
  return String(value || '')
    .split(/[,，\s]+/)
    .map((text) => text.trim())
    .filter(Boolean)
}

// "1-3,5" → [1,2,3,5]；上限防止异常数据撑爆内存。
export function expandEpisodes(text, cap = 600) {
  const out = []
  const raw = String(text == null ? '' : text)
  const parts = raw.split(',')
  for (const part of parts) {
    const token = part.trim()
    if (!token) continue
    const range = token.match(/^(\d+)\s*-\s*(\d+)$/)
    if (range) {
      const from = Number(range[1])
      const to = Number(range[2])
      if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) continue
      for (let n = from; n <= to && out.length < cap; n += 1) out.push(n)
      continue
    }
    const single = token.match(/^\d+$/)
    if (single) out.push(Number(token))
    if (out.length >= cap) break
  }
  return Array.from(new Set(out)).sort((a, b) => a - b)
}

export function episodesText(list) {
  if (!list || !list.length) return ''
  const sorted = Array.from(new Set(list.map(Number).filter((n) => Number.isFinite(n)))).sort((a, b) => a - b)
  const chunks = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i < sorted.length; i += 1) {
    const current = sorted[i]
    if (current === prev + 1) {
      prev = current
      continue
    }
    chunks.push(start === prev ? String(start) : `${start}-${prev}`)
    start = current
    prev = current
  }
  chunks.push(start === prev ? String(start) : `${start}-${prev}`)
  return chunks.join(',')
}

// 覆盖校验：除了「无待补集、有入库集数」，还要确认已入库集数覆盖达到总集数。
// coveredList/neededList 为 expandEpisodes 展开后的数字数组；total 为 TMDB 总集数。
// total 未知（0）时退回原口径：无待补且有覆盖；集号不连续的特殊集用「数量≥总集数 且 最大集号≥总集数」弱条件，避免误拦真齐全。
export function isCoveredComplete(coveredList, neededList, total) {
  const covered = (coveredList || []).map(Number).filter((n) => Number.isFinite(n))
  const needed = (neededList || []).map(Number).filter((n) => Number.isFinite(n))
  const t = Number(total) || 0
  if (t <= 0) return needed.length === 0 && covered.length > 0
  if (needed.length > 0 || covered.length === 0) return false
  const maxCovered = Math.max(...covered)
  return covered.length >= t && maxCovered >= t
}

export function seasonLabel(season) {
  const number = Number(season)
  if (!Number.isFinite(number) || number <= 0) return '全剧'
  return `S${String(number).padStart(2, '0')}`
}

export function poolKey(item) {
  return `${Number(item.proxy_id || 0)}:${Number(item.tmdb_id || 0)}:${Number(item.season || 0)}`
}

export function isoNow(now) {
  return new Date(now || Date.now()).toISOString()
}

export function pushHistory(list, entry, cap = 200) {
  const next = [entry].concat(list || [])
  return next.slice(0, cap)
}

export function nameKey(value) {
  return String(value || '').replace(/[\s·:：\-—_、,，。．.！!？?（）()【】\[\]]/g, '').toLowerCase()
}

export function ruleTitleMatch(title, rule) {
  const name = String(title || '').toLowerCase()
  if (rule.exclude && rule.exclude.some((word) => word && name.includes(word.toLowerCase()))) return false
  if (!rule.include || !rule.include.length) return true
  return rule.include.some((word) => word && name.includes(word.toLowerCase()))
}

export function seasonAllowed(season, rule) {
  const number = Number(season)
  if (!Number.isFinite(number)) return false
  if (number === 0 && !rule.special) return false
  const picked = expandEpisodes(rule.seasons, 200)
  if (!picked.length) return true
  return picked.includes(number)
}

// 1.0.x 的账本是 { "实例:TMDB:季": { intent_id, episodes, title, poster_path ... } }，
// 升级后第一轮把它接管成新结构，别让已经建好的订阅变成孤儿。
export function importLegacyLedger(ledger) {
  if (!ledger || typeof ledger !== 'object' || Array.isArray(ledger)) return []
  return Object.keys(ledger).map((key) => {
    const item = ledger[key] || {}
    const parts = String(key).split(':')
    const proxyId = Number(parts[0] || 0)
    const tmdbId = Number(parts[1] || 0)
    const season = Number(parts[2] || item.season || 0)
    const firstSeen = Number(item.first_seen || 0)
    const posterURL = String(item.poster_url || '')
    return {
      key,
      pool_id: Number(item.intent_id || 0) || null,
      title: String(item.title || ''),
      season,
      tmdb_id: tmdbId,
      proxy_id: proxyId,
      poster_path: String(item.poster_path || ''),
      poster_url: /^https?:\/\//.test(posterURL) || posterURL.startsWith('/') ? posterURL : '',
      covered: '',
      needed: String(item.episodes || ''),
      rule: '',
      created_at: firstSeen > 0 ? new Date(firstSeen).toISOString() : isoNow(),
      checked_at: isoNow(),
      state: '进行中',
    }
  }).filter((entry) => entry.key && entry.title && entry.tmdb_id)
}
