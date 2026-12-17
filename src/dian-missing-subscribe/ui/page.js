import { CSS } from './styles.js'
import { DEFAULT_CONFIG, normalizeConfig, seasonLabel, shortTime, posterBox, el, nameKey } from './lib.js'

const KEYS = { config: 'config', rules: 'rules', subs: 'subs', history: 'history', lastRun: 'last_run', tmdb: 'tmdb_cache_v2', awaiting: 'awaiting', libNames: 'lib_names' }
const TABS = [
  ['overview', '总览'],
]

export function mount(element, ctx) {
  const state = {
    rulesOpen: false,
    collapsedSubs: false,
    collapsedUnair: false,
    subPage: 0,
    unairPage: 0,
    recordsOpen: false,
    settingsOpen: false,
    tab: 'overview',
    config: Object.assign({}, DEFAULT_CONFIG),
    rules: [],
    subs: [],
    history: [],
    lastRun: null,
    tmdbCache: {},
    confirm: null,
    awaiting: [],
    libNames: new Set(),
    libraries: [],
    editing: null,
    attention: [],
    busy: false,
    toast: '',
    error: '',
    loaded: false,
  }
  let toastTimer = 0

  const style = el('style', { text: CSS })
  const page = el('section', { class: 'ms-page' })
  const headTitles = el('div', { class: 'ms-head-titles' },
    el('h1', { text: '缺集自动订阅' }),
    el('p', { text: '按规则把缺集变成订阅' }))
  const headActions = el('div', { class: 'ms-head-actions' })
  const tabs = el('nav', { class: 'ms-tabs' + (TABS.length <= 1 ? ' is-single' : '') })
  const body = el('main', { class: 'ms-body' })

  page.appendChild(el('header', { class: 'ms-head' }, headTitles, headActions))
  page.appendChild(tabs)
  page.appendChild(body)
  element.appendChild(style)
  element.appendChild(page)

  // 跟随宿主主题：读宿主的 --app-bg 亮度决定深浅，宿主换主题时实时重算
  function isLightValue(raw) {
    const v = String(raw || '').trim()
    let r, g, b
    const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
    if (hex) {
      let h = hex[1]
      if (h.length === 3) h = h.split('').map((c) => c + c).join('')
      r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16)
    } else {
      const m = v.match(/rgba?\(([^)]+)\)/)
      if (!m) return null
      const parts = m[1].split(',').map((x) => parseFloat(x))
      r = parts[0]; g = parts[1]; b = parts[2]
    }
    if (![r, g, b].every((n) => Number.isFinite(n))) return null
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.58
  }
  function syncTheme() {
    const root = document.documentElement
    const theme = String(root.getAttribute('data-theme') || '').toLowerCase()
    const cls = String(root.className || '').toLowerCase()
    let light
    // 宿主用 html 上的 dark 类（或 data-theme）表达主题，优先认这个
    if (/\bdark\b/.test(cls) || theme === 'dark') light = false
    else if (theme === 'light' || /\blight\b/.test(cls)) light = true
    if (light === undefined) {
      // 没有明确标记时，用宿主给的背景色亮度判断
      const shell = document.body || root
      light = isLightValue(getComputedStyle(shell).backgroundColor)
      if (light === null) light = isLightValue(getComputedStyle(root).getPropertyValue('--app-bg'))
      if (light === null) light = isLightValue(getComputedStyle(page).getPropertyValue('--app-bg'))
      if (light === null) light = false
    }
    page.classList.toggle('ms-light', !!light)
  }
  syncTheme()
  try {
    const mo = new MutationObserver(() => syncTheme())
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] })
    if (document.body) mo.observe(document.body, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] })
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: light)')
      if (mq.addEventListener) mq.addEventListener('change', syncTheme)
      else if (mq.addListener) mq.addListener(syncTheme)
    }
  } catch (e) {}

  if (ctx.navigation?.close) headActions.appendChild(el('button', {
    class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '返回',
    onclick: () => ctx.navigation.close(),
  }))
  if (ctx.navigation?.openSidebar) headActions.appendChild(el('button', {
    class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '菜单',
    onclick: () => ctx.navigation.openSidebar(),
  }))

  const refresh = el('button', { class: 'ms-btn ms-run-refresh', type: 'button', text: '刷新', onclick: () => load(true) })
  const runNow = el('button', { class: 'ms-btn ms-btn-primary ms-run-go', type: 'button', text: '立即运行', onclick: () => runScan() })

  TABS.forEach(([key, label]) => {
    const node = el('button', {
      class: 'ms-tab', type: 'button', text: label,
      'aria-selected': 'false', dataset: { tab: key },
    })
    node.addEventListener('click', () => { state.tab = key; render() })
    tabs.appendChild(node)
  })

  function showToast(text) {
    state.toast = text
    renderToast()
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { state.toast = ''; renderToast() }, 4000)
  }

  function renderToast() {
    const existing = body.querySelector('.ms-toast')
    if (existing) existing.remove()
    if (!state.toast) return
    body.appendChild(el('div', { class: 'ms-toast', text: state.toast, role: 'status' }))
  }

  // 弹窗关闭：先播退场动画，结束后再改状态并重渲染，避免节点被瞬间移除。
  function closeModal(mask, done) {
    if (!mask || !mask.classList) { done(); return }
    mask.classList.add('ms-modal-closing')
    setTimeout(done, 170)
  }

  async function load(manual) {
    if (state.busy) return
    state.busy = true
    render()
    try {
      const [config, rules, subs, history, lastRun, tmdbCache, awaiting, libNames, libraries] = await Promise.all([
        ctx.storage.get(KEYS.config),
        ctx.storage.get(KEYS.rules),
        ctx.storage.get(KEYS.subs),
        ctx.storage.get(KEYS.history),
        ctx.storage.get(KEYS.lastRun),
        ctx.storage.get(KEYS.tmdb),
        ctx.storage.get(KEYS.awaiting),
        ctx.storage.get(KEYS.libNames),
        loadLibraries(),
      ])
      state.config = normalizeConfig(config)
      state.rules = Array.isArray(rules) ? rules : []
      state.subs = Array.isArray(subs) ? subs : []
      state.history = Array.isArray(history) ? history : []
      state.lastRun = lastRun && typeof lastRun === 'object' ? lastRun : null
      state.tmdbCache = tmdbCache && typeof tmdbCache === 'object' ? tmdbCache : {}
      state.awaiting = Array.isArray(awaiting) ? awaiting : []
      state.libNames = new Set((Array.isArray(libNames) ? libNames : []).map((n) => String(n || '')))
      state.libraries = libraries
      await loadAttention()
      state.error = ''
      state.loaded = true
      if (manual) showToast('已刷新')
    } catch (error) {
      state.error = String((error && error.message) || error)
      state.loaded = true
    } finally {
      state.busy = false
      render()
    }
  }

  const JOB_TITLES = { scan: '扫描缺集', audit: '核对订阅', hook: '缺集管理触发', watch: '缺集管理监听' }

  async function loadAttention() {
    try {
      const runs = await ctx.tasks.list(200)
      const arr = Array.isArray(runs) ? runs : (runs && runs.runs) || []
      state.attention = arr.filter((r) => r && r.status === 'attention_required')
    } catch (error) {
      state.attention = []
    }
  }

  async function actAttention(id, action) {
    if (state.busy) return
    state.busy = true
    render()
    try {
      if (action === 'retry') await ctx.tasks.retry(id)
      else await ctx.tasks.cancel(id)
      showToast(action === 'retry' ? '已重新提交核对' : '已取消中断任务')
      await load(true)
    } catch (error) {
      showToast(`操作失败：${error.message}`)
      state.busy = false
      render()
    }
  }

  async function loadLibraries() {
    try {
      const res = await ctx.api.get('/api/plugin-host/emby/libraries')
      const items = Array.isArray(res && res.items) ? res.items : []
      return items.map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || item.id || ''),
        proxyId: Number(item.proxy_id || 0),
      }))
    } catch (error) {
      return []
    }
  }

  async function runScan() {
    if (state.busy) return
    state.busy = true
    render()
    const before = state.lastRun && state.lastRun.at
    let submitted = false
    try {
      // 宿主按 (business_key, input) 幂等去重：相同业务键会返回已完成的旧任务、不再重跑。
      // 手动「立即运行」每次都要真扫一轮，业务键带时间戳保证唯一，避免命中旧任务回放。
      await ctx.tasks.run('scan', `manual:scan:${Date.now()}`, { manual: true })
      submitted = true
      showToast('已提交运行，跑完自动刷新')
    } catch (error) {
      showToast(`提交失败：${error.message}`)
    } finally {
      state.busy = false
      render()
    }
    if (!submitted) return
    // 等后台把上一轮结果写进 last_run，再整体重读一次，页面数字跟着更新
    const started = Date.now()
    let done = false
    while (Date.now() - started < 180000) {
      await new Promise((resolve) => setTimeout(resolve, 3000))
      let last = null
      try { last = await ctx.storage.get(KEYS.lastRun) } catch (error) { last = null }
      if (last && last.at && last.at !== before) { done = true; break }
    }
    // 扫描结束后还会紧接着核对，留点余量再读
    await new Promise((resolve) => setTimeout(resolve, done ? 6000 : 0))
    await load(true)
  }

  function render() {
    tabs.querySelectorAll('.ms-tab').forEach((node) => {
      node.setAttribute('aria-selected', node.dataset.tab === state.tab ? 'true' : 'false')
    })
    refresh.disabled = state.busy
    runNow.disabled = state.busy
    body.replaceChildren()
    if (!state.loaded) {
      body.appendChild(el('div', { class: 'ms-load', text: '正在读取插件数据…' }))
      return
    }
    if (state.error) {
      body.appendChild(el('div', { class: 'ms-card' },
        el('div', { class: 'ms-card-title' }, el('h2', { text: '读取失败' })),
        el('p', { class: 'ms-hint', text: state.error })))
    }
    if (state.tab === 'overview') body.appendChild(viewOverview())
    if (state.rulesOpen) body.appendChild(rulesModal())
    if (state.editing) body.appendChild(ruleModal(state.editing))
    if (state.tab === 'subs') body.appendChild(viewSubs())
    if (state.recordsOpen) body.appendChild(recordsModal())
    if (state.settingsOpen) body.appendChild(settingsModal())
    if (state.confirm) body.appendChild(confirmModal(state.confirm))
    renderToast()
  }


  /* ---------- 总览 ---------- */

  function viewOverview() {
    const frag = document.createDocumentFragment()
    const attention = attentionCard()
    if (attention) frag.appendChild(attention)
    frag.appendChild(bandLastRun())
    frag.appendChild(autoRow())
    frag.appendChild(subCard())
    const waiting = waitingCard()
    if (waiting) frag.appendChild(waiting)
    return frag
  }

  function attentionCard() {
    if (!state.attention.length) return null
    const rows = state.attention.map((r) => {
      const title = JOB_TITLES[r.job_id] || r.job_id
      const desc = r.message || r.error || '任务被宿主中断，待核对已提交的结果'
      const ops = el('div', { class: 'ms-att-ops' },
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-primary', type: 'button', text: '重试', onclick: () => actAttention(r.id, 'retry') }),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '取消', onclick: () => actAttention(r.id, 'cancel') }))
      return el('div', { class: 'ms-att-row' },
        el('div', { class: 'ms-att-info' },
          el('div', { class: 'ms-att-title', text: title }),
          el('div', { class: 'ms-att-desc', text: desc })),
        ops)
    })
    return el('div', { class: 'ms-card ms-att-card' },
      el('div', { class: 'ms-card-title' }, el('h2', { text: `待核对任务 · ${state.attention.length}` })),
      el('p', { class: 'ms-hint', text: '任务被宿主中断后会锁住同类型自动运行，需先重试核对或取消后才能再次运行。' }),
      el('div', { class: 'ms-att-list' }, ...rows))
  }

  function bandLastRun() {
    const run = state.lastRun
    const children = [el('span', { class: 'ms-dot' }), el('span', { text: '上次运行' })]
    if (!run) {
      children.push(el('span', { text: '暂无运行记录' }))
    } else {
      children.push(el('b', { text: shortTime(run.at) }))
      if (run.trigger) children.push(el('span', { class: 'ms-chip', text: String(run.trigger) }))
      if (Number.isFinite(Number(run.checked))) children.push(el('span', { text: `检查 ${Number(run.checked)} 季` }))
      if (Number.isFinite(Number(run.created))) children.push(el('span', { class: 'ms-chip', text: `订阅 ${Number(run.created)}` }))
      if (Number(run.failed) > 0) children.push(el('span', { class: 'ms-tag ms-tag-warn', text: `失败 ${Number(run.failed)}` }))
    }
    return el('div', { class: 'ms-card ms-lastrun' }, children)
  }

  function autoRow() {
    const button = el('button', {
      class: 'ms-switch', type: 'button', 'aria-checked': state.config.autoRun ? 'true' : 'false',
      'aria-label': state.config.autoRun ? '关闭自动运行' : '开启自动运行',
      onclick: () => toggleConfig('autoRun', !state.config.autoRun),
    })
    const on = Boolean(state.config.autoRun)
    const ruleNames = state.rules.filter((rule) => rule.enabled !== false).map((rule) => rule.name)
    const ruleHint = state.rules.length
      ? (ruleNames.length ? ruleNames.slice(0, 3).join('、') : '全部规则已停用')
      : '还没有规则'
    const ruleEntry = el('button', {
      class: 'ms-rule-entry', type: 'button', title: '点击编辑订阅规则',
      onclick: () => { state.rulesOpen = true; state.recordsOpen = false; state.editing = null; render() },
    },
      el('span', { class: 'ms-rule-entry-top', text: `规则 ${state.rules.length} 条` }),
      el('span', { class: 'ms-rule-entry-sub', text: ruleHint }))
    const recordEntry = el('button', {
      class: 'ms-rule-entry', type: 'button', title: '点击查看运行记录',
      onclick: () => { state.recordsOpen = true; state.rulesOpen = false; render() },
    },
      el('span', { class: 'ms-rule-entry-top', text: `记录 ${state.history.length} 条` }),
      el('span', { class: 'ms-rule-entry-sub', text: state.history.length ? shortTime(state.history[0].at) : '暂无记录' }))
    const main = el('div', { class: 'ms-toggle-row ms-auto-row' }, button,
      el('div', { class: 'ms-toggle-text' },
        el('strong', { text: '自动运行' },
          el('span', { class: 'ms-toggle-state ' + (on ? 'is-on' : 'is-off'), text: on ? '已开启' : '已关闭' })),
        el('span', { text: '每小时扫一次 · 每 10 分钟核对一次' })),
      refresh, runNow,
      el('div', { class: 'ms-toggle-entries' }, ruleEntry, recordEntry,
        el('button', {
          class: 'ms-rule-entry', type: 'button', title: '点击修改运行设置',
          onclick: () => { state.settingsOpen = true; state.rulesOpen = false; state.recordsOpen = false; render() },
        },
          el('span', { class: 'ms-rule-entry-top', text: '设置' }),
          el('span', { class: 'ms-rule-entry-sub', text: `单轮 ${state.config.maxPerRound} · 间隔 ${state.config.intervalMs}ms` }))))

    if (state.busy) main.appendChild(el('span', { class: 'ms-run-note', text: '正在运行…' }))

    return el('div', { class: 'ms-card ms-auto-card' }, main)
  }

  // 总览里先看一眼订阅了什么。
  // 分页：手机每页 6 条，桌面每页 15 条
  function pageSize() {
    return window.innerWidth <= 560 ? 6 : 15
  }

  function pager(key, total, pages, page) {
    if (pages <= 1) return null
    const prev = el('button', {
      class: 'ms-btn ms-btn-sm ms-page-btn', type: 'button', text: '上一页',
      disabled: page === 0,
      onclick: () => { if (page > 0) { state[key] = page - 1; render() } },
    })
    const next = el('button', {
      class: 'ms-btn ms-btn-sm ms-page-btn', type: 'button', text: '下一页',
      disabled: page >= pages - 1,
      onclick: () => { if (page < pages - 1) { state[key] = page + 1; render() } },
    })
    return el('div', { class: 'ms-pager' }, prev,
      el('span', { class: 'ms-page-info', text: `${page + 1} / ${pages}` }), next)
  }

  function paginate(key, list) {
    const size = pageSize()
    const pages = Math.max(1, Math.ceil(list.length / size))
    const page = Math.min(Math.max(0, state[key] || 0), pages - 1)
    return { items: list.slice(page * size, page * size + size), pager: pager(key, list.length, pages, page) }
  }

  // 区块标题 + 收起/展开按钮：点击只切 class，交给 CSS 过渡，避免重绘打断动画
  function foldHead(text, key, body) {
    const collapsed = Boolean(state[key])
    const btn = el('button', {
      class: 'ms-fold' + (collapsed ? ' is-collapsed' : ''),
      type: 'button',
      'aria-expanded': collapsed ? 'false' : 'true',
      'aria-label': collapsed ? '展开' : '收起',
      title: collapsed ? '展开' : '收起',
    }, el('span', { class: 'ms-fold-chev' }))
    btn.addEventListener('click', () => {
      state[key] = !state[key]
      btn.classList.toggle('is-collapsed', state[key])
      btn.setAttribute('aria-expanded', state[key] ? 'false' : 'true')
      btn.setAttribute('aria-label', state[key] ? '展开' : '收起')
      btn.title = state[key] ? '展开' : '收起'
      body.classList.toggle('is-collapsed', state[key])
    })
    return el('div', { class: 'ms-card-title ms-fold-head' }, el('h2', { text }), btn)
  }

  function subCard() {
    const aired = state.subs.filter((sub) => sub && !isUnaired(sub))
    const pending = aired.filter((sub) => sub.needed)
    const done = aired.length - pending.length
    if (!aired.length) {
      const emptyHead = foldHead(`订阅中的季（${aired.length}）`, 'collapsedSubs', el('div', {}))
      return el('div', { class: 'ms-card' }, emptyHead, el('div', { class: 'ms-empty', text: '还没有订阅中的季' }))
    }
    const paged = paginate('subPage', pending.concat(aired.filter((sub) => !sub.needed)))
    const list = el('div', { class: 'ms-recent ms-cols2' })
    paged.items.forEach((sub) => list.appendChild(subRow(sub)))
    const body = el('div', { class: 'ms-fold-body' + (state.collapsedSubs ? ' is-collapsed' : '') },
      list, paged.pager)
    const card = el('div', { class: 'ms-card' }, foldHead(`订阅中的季（${aired.length}）`, 'collapsedSubs', body), body)
    return card
  }

  // 标题行：剧名胶囊本身即 TMDB 超链接（新标签页打开），右侧并排评分。
  function titleNode(item, title, season, base = 'ms-recent-title') {
    const id = Number((item && item.tmdb_id) || 0)
    const text = `${title || '—'} ${seasonLabel(season)}`
    const line = el('span', { class: 'ms-title-line' })
    const href = id
      ? (season ? `https://www.themoviedb.org/tv/${id}/season/${Number(season)}` : `https://www.themoviedb.org/tv/${id}`)
      : ''
    const titleEl = href
      ? el('a', { class: base, href, target: '_blank', rel: 'noopener noreferrer', title: '在 TMDB 查看', text })
      : el('strong', { class: base, text })
    line.appendChild(titleEl)
    const rating = ratingOf(id)
    if (rating) line.appendChild(rating)
    return line
  }

  // 评分是剧级信息，取自插件自己缓存的 TMDB 详情；没人评分（vote_count=0）就不显示。
  function ratingOf(id) {
    if (!id) return null
    const entry = state.tmdbCache[String(id)]
    const data = (entry && entry.data) || {}
    const vote = Number(data.vote || 0)
    const votes = Number(data.votes || 0)
    if (!(votes > 0) || !(vote > 0)) return null
    const node = el('span', { class: 'ms-tmdb-rating', title: `TMDB 评分 ${vote.toFixed(1)}（${votes} 人评分）` })
    node.appendChild(el('span', { class: 'ms-tmdb-star', text: '★' }))
    node.appendChild(el('span', { text: vote.toFixed(1) }))
    return node
  }

  // 历史条目里没写 tmdb_id，但 key 是 proxy:tmdb:season，能抠出来。
  function tmdbOf(item) {
    const direct = Number((item && item.tmdb_id) || 0)
    if (direct) return direct
    const parts = String((item && item.key) || '').split(':')
    const fromKey = parts.length >= 3 ? Number(parts[1]) : 0
    if (fromKey) return fromKey
    const sub = state.subs.find((entry) => entry && entry.key === (item && item.key))
    if (sub && sub.tmdb_id) return Number(sub.tmdb_id)
    return 0
  }

  function subRow(sub) {
    const info = el('div', { class: 'ms-recent-main' })
    // 窄卡片：标题独占一行，标签挪到第二行，避免剧名被挤成省略号。
    info.appendChild(el('div', { class: 'ms-recent-top' }, titleNode(sub, sub.title, sub.season)))
    const meta = el('div', { class: 'ms-recent-meta' },
      el('span', { class: `ms-tag ms-tag-${sub.needed ? 'info' : 'ok'}`, text: '已播出' }))
    const missText = sub.needed ? '缺 ' + sub.needed : '无待补集'
    meta.appendChild(el('span', { class: `ms-tag ms-tag-${sub.needed ? 'warn' : 'ok'}`, text: missText }))
    info.appendChild(meta)
    info.appendChild(el('div', { class: 'ms-recent-meta' }, el('span', { class: 'ms-tag ms-tag-ok', text: '已订阅' })))
    const rowEl = el('div', { class: 'ms-recent-row' })
    rowEl.appendChild(posterBox(sub))
    rowEl.appendChild(info)
    rowEl.appendChild(cancelBtn(sub))
    return rowEl
  }

  function cancelBtn(sub) {
    return el('button', {
      class: 'ms-btn ms-btn-sm ms-btn-ghost ms-btn-compact', type: 'button', text: '×',
      title: '取消这条订阅', 'aria-label': '取消订阅', onclick: () => { state.confirm = sub; render() },
    })
  }

  // 还没开播的季单独列出来，不必混在订阅记录里。
  function waitingCard() {
    const rows = unairedRows()
    if (!rows.length) return null
    const paged = paginate('unairPage', rows)
    const list = el('div', { class: 'ms-recent ms-cols2' })
    paged.items.forEach((row) => list.appendChild(unairRow(row, row.sub || null)))
    const body = el('div', { class: 'ms-fold-body' + (state.collapsedUnair ? ' is-collapsed' : '') },
      list, paged.pager)
    return el('div', { class: 'ms-card' }, foldHead('未播出（' + rows.length + '）', 'collapsedUnair', body), body)
  }

  function unairRow(row, sub) {
    const info = el('div', { class: 'ms-recent-main' })
    info.appendChild(el('div', { class: 'ms-recent-top' }, titleNode(row, row.title, row.season)))
    const meta = el('div', { class: 'ms-recent-meta' },
      el('span', { class: 'ms-tag ms-tag-muted', text: '未播出' }))
    meta.appendChild(el('span', { class: 'ms-tag ms-tag-info', text: '开播 ' + (row.air || '待定') }))
    info.appendChild(meta)
    const foot = el('div', { class: 'ms-recent-meta' })
    foot.appendChild(el('span', { class: `ms-tag ms-tag-${sub ? 'ok' : 'muted'}`, text: sub ? '已订阅' : '开播后订阅' }))
    info.appendChild(foot)
    const rowEl = el('div', { class: 'ms-recent-row' })
    rowEl.appendChild(posterBox({ poster_path: row.poster_path }))
    rowEl.appendChild(info)
    if (sub) rowEl.appendChild(cancelBtn(sub))
    return rowEl
  }

  function todayYmd() {
    const now = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  }

  // 开播日期取自插件自己缓存的 TMDB 季信息，没有就直接用订阅条目里记的。
  function airDateOf(sub) {
    if (sub && sub.air_date) return String(sub.air_date)
    const entry = state.tmdbCache[String(sub && sub.tmdb_id || '')]
    const seasons = entry && entry.data && Array.isArray(entry.data.seasons) ? entry.data.seasons : []
    const found = seasons.find((item) => Number(item.season) === Number(sub && sub.season))
    return found && found.air_date ? String(found.air_date) : ''
  }

  function isUnaired(sub) {
    const air = airDateOf(sub)
    return Boolean(air) && air > todayYmd()
  }

  function unairedSubs() {
    return state.subs.filter((sub) => sub && isUnaired(sub))
  }

  // 未播出 = 已订阅但没开播的季 + TMDB 里已知还没开播的季（库里其它插件订的也算）
  function unairedRows() {
    const rows = []
    const seen = new Set()
    const own = new Map()
    state.subs.forEach((sub) => own.set(Number(sub.tmdb_id) + ':' + Number(sub.season), sub))
    unairedSubs().forEach((sub) => {
      const air = airDateOf(sub)
      const subKey = Number(sub.tmdb_id) + ':' + Number(sub.season)
      seen.add(subKey)
      rows.push({ title: sub.title, season: sub.season, air, poster_path: sub.poster_path, sub })
    })
    // 库内还有哪些剧（扫描时写入），库里删掉的剧不再出现在未播出里。
    const lib = state.libNames || new Set()
    Object.keys(state.tmdbCache).forEach((id) => {
      const entry = state.tmdbCache[id] || {}
      const data = entry.data || {}
      const title = String(data.title || '')
      if (lib.size && !lib.has(nameKey(title))) return
      const seasons = Array.isArray(data.seasons) ? data.seasons : []
      seasons.forEach((season) => {
        const air = String(season.air_date || '')
        const today = todayYmd()
        if (air && air <= today) return
        if (Number(season.season) <= 0) return
        const key = Number(id) + ':' + Number(season.season)
        if (seen.has(key)) return
        seen.add(key)
        rows.push({
          title, season: season.season, air, tmdb_id: Number(id),
          poster_path: season.poster || data.poster || '', sub: own.get(key) || null,
        })
      })
    })
    state.awaiting.forEach((item) => {
      if (!item || !item.tmdb_id) return
      if (lib.size && !lib.has(nameKey(item.title))) return
      const key = Number(item.tmdb_id) + ':' + Number(item.season)
      if (seen.has(key)) return
      seen.add(key)
      rows.push({
        title: item.title || '', season: item.season, air: String(item.air || ''), tmdb_id: Number(item.tmdb_id),
        poster_path: item.poster_path || '', sub: own.get(key) || null,
      })
    })
    return rows.sort((a, b) => String(a.air || '').localeCompare(String(b.air || '')))
  }

  function settingsModal() {
    const mask = el('div', { class: 'ms-modal' })
    const close = () => closeModal(mask, () => { state.settingsOpen = false; render() })
    mask.addEventListener('click', (event) => { if (event.target === mask) close() })
    const card = el('div', { class: 'ms-modal-card ms-settings-card' },
      el('div', { class: 'ms-modal-head' },
        el('h2', { text: '运行设置' }),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '关闭', onclick: close })))
    settingsForm(card)
    mask.appendChild(card)
    return mask
  }

  function settingsForm(card) {
    const maxField = numberField('单轮最多订阅', state.config.maxPerRound, 1, 100, 1, '超出留到下一轮')
    const coolField = numberField('失败重试冷却（天）', state.config.cooldownDays, 0, 90, 1, '仅本插件订阅')
    const intervalField = numberField('订阅间隔（毫秒）', state.config.intervalMs, 0, 10000, 100, '0 不等待')
    const freshValue = state.config.freshMinutes == null ? 60 : state.config.freshMinutes
    const freshField = numberField('新入库保护（分钟）', freshValue, 0, 1440, 10, '新入库等这么久再查，0 不等')
    const histDaysField = numberField('记录保留天数', state.config.historyDays == null ? 30 : state.config.historyDays, 0, 365, 1, '0 不按时间清理')
    const histMaxField = numberField('记录最多条数', state.config.historyMax == null ? 300 : state.config.historyMax, 20, 2000, 10, '超出自动删旧记录')
    const dropBox = el('input', { type: 'checkbox', 'aria-label': '剧集被删就删订阅' })
    dropBox.checked = state.config.dropWhenDeleted !== false
    const checkBox = el('input', { type: 'checkbox', 'aria-label': '每 10 分钟自动核对' })
    checkBox.checked = state.config.checkLedger !== false
    const afterBox = el('input', { type: 'checkbox', 'aria-label': '扫描完成后立即核对' })
    afterBox.checked = state.config.afterScanAudit !== false

    const save = el('button', {
      class: 'ms-btn ms-btn-primary ms-btn-sm', type: 'button', text: '保存设置',
      onclick: async () => {
        const next = normalizeConfig({
          autoRun: state.config.autoRun,
          checkLedger: checkBox.checked,
          dropWhenDeleted: dropBox.checked,
          maxPerRound: Number(maxField.querySelector('input').value),
          cooldownDays: Number(coolField.querySelector('input').value),
          intervalMs: Number(intervalField.querySelector('input').value),
          freshMinutes: Number(freshField.querySelector('input').value),
          historyDays: Number(histDaysField.querySelector('input').value),
          historyMax: Number(histMaxField.querySelector('input').value),
          afterScanAudit: afterBox.checked,
        })
        try {
          state.config = next
          await ctx.storage.set(KEYS.config, next)
          state.settingsOpen = false
          showToast('设置已保存')
          render()
        } catch (error) {
          showToast(`保存失败：${error.message}`)
        }
      },
    })

    card.appendChild(el('div', { class: 'ms-form-grid' }, maxField, coolField, intervalField, freshField, histDaysField, histMaxField))
    card.appendChild(el('div', { class: 'ms-checks' },
      el('label', { class: 'ms-check' }, dropBox, '剧集被删就删订阅'),
      el('label', { class: 'ms-check' }, checkBox, '每 10 分钟自动核对'),
      el('label', { class: 'ms-check' }, afterBox, '扫描完成后立即核对')))
    card.appendChild(el('div', { class: 'ms-form-foot' },
      el('span', { class: 'ms-hint', text: '随插件保存，升级不清空' }),
      save))
  }

  function numberField(label, value, min, max, step, hint) {
    return el('div', { class: 'ms-field' },
      el('label', { text: label }),
      el('input', {
        type: 'number', value: String(value == null ? '' : value),
        min: String(min), max: String(max), step: String(step), 'aria-label': label,
      }),
      el('span', { class: 'ms-hint', text: hint }))
  }

  function recentCard() {
    const rows = state.history.slice(0, 4)
    const card = el('div', { class: 'ms-card' },
      el('div', { class: 'ms-card-title' },
        el('h2', { text: '最近记录' }),
        el('button', {
          class: 'ms-btn ms-btn-sm', type: 'button', text: '查看全部',
          onclick: () => { state.recordsOpen = true; render() },
        })))
    if (!rows.length) {
      card.appendChild(el('div', { class: 'ms-empty', text: '还没有运行记录，点「立即运行」试一次' }))
      return card
    }
    card.appendChild(el('div', { class: 'ms-recent ms-list' }, rows.map((item) => recordRow(item))))
    return card
  }

  function recordRow(item) {
    const tone = ACTION_TONE[item.action] || 'muted'
    const cover = item.poster_path || item.poster_url || coverOf(item)
    // 老记录没存 tmdb_id，就从账本里同一条订阅借一个，保证能点开 TMDB。
    const tmdbId = tmdbOf(item) || tmdbIdByTitle(item.title)
    const main = el('div', { class: 'ms-recent-main' },
      el('div', { class: 'ms-recent-top' },
        titleNode({ tmdb_id: tmdbId }, item.title, item.season),
        el('span', { class: `ms-tag ms-tag-${tone}`, text: item.label || ACTION_LABEL[item.action] || '记录' })))
    if (item.rule) main.appendChild(el('span', { class: 'ms-recent-sub', text: `规则 · ${item.rule}` }))
    main.appendChild(el('span', { class: 'ms-recent-time', text: shortTime(item.at) }))
    return el('div', { class: 'ms-recent-row' },
      posterBox({ poster_path: cover, poster_url: item.poster_url, title: item.title }),
      main)
  }

  // 老记录既没 tmdb_id 又对不上账本时，按剧名去 TMDB 缓存里找。
  function tmdbIdByTitle(title) {
    const target = nameKey(title)
    if (!target) return 0
    const hit = Object.keys(state.tmdbCache).find((id) => nameKey(((state.tmdbCache[id] || {}).data || {}).title) === target)
    return hit ? Number(hit) : 0
  }

  // 老记录里没存海报，就拿账本/池子里同一条订阅的封面补上。
  function coverOf(item) {
    if (!item || !item.key) return ''
    const hit = state.subs.find((sub) => sub && (sub.key === item.key || (Number(sub.tmdb_id) === Number(item.tmdb_id) && Number(sub.season) === Number(item.season))))
    return (hit && hit.poster_path) || ''
  }

  /* ---------- 规则 ---------- */

  function rulesModal() {
    const mask = el('div', { class: 'ms-modal' })
    const close = () => closeModal(mask, () => { state.rulesOpen = false; render() })
    mask.addEventListener('click', (event) => {
      if (event.target === mask) close()
    })
    const head = el('div', { class: 'ms-modal-head' },
      el('h2', { text: `订阅规则（${state.rules.length}）` }),
      el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '关闭', onclick: close }))
    const card = el('div', { class: 'ms-modal-card ms-rules-card' }, head)
    if (!state.rules.length) {
      card.appendChild(el('div', { class: 'ms-empty', text: '暂无规则，新增后按关键词挑选剧集' }))
    }
    state.rules.forEach((rule) => card.appendChild(ruleCard(rule)))
    card.appendChild(el('div', { class: 'ms-form-foot' },
      el('span', { class: 'ms-hint', text: '点「编辑」改关键词与阈值' }),
      el('button', { class: 'ms-btn ms-btn-sm ms-btn-primary', type: 'button', text: '新增规则', onclick: () => openRule(null) })))
    mask.appendChild(card)
    return mask
  }

  function viewRules() {
    const frag = document.createDocumentFragment()
    const head = el('div', { class: 'ms-card-title' },
      el('h2', { text: '订阅规则' }),
      el('button', {
        class: 'ms-btn ms-btn-sm ms-btn-primary', type: 'button', text: '新增规则',
        onclick: () => openRule(null),
      }))
    const card = el('div', { class: 'ms-card' }, head)
    if (!state.rules.length) {
      card.appendChild(el('div', { class: 'ms-empty', text: '暂无规则，新增后按关键词挑选剧集' }))
    }
    state.rules.forEach((rule) => card.appendChild(ruleCard(rule)))
    frag.appendChild(card)
    if (state.editing) frag.appendChild(ruleModal(state.editing))
    return frag
  }

  function openRule(source) {
    state.rulesOpen = false
    if (source) state.editing = Object.assign({}, source)
    else state.editing = { id: '', name: '', enabled: true, include: [], exclude: [], seasons: '', minMissing: 1, status: 'all', proxyId: 0, libraryIds: [], special: false }
    render()
  }

  function ruleCard(rule) {
    const enabled = rule.enabled !== false
    const toggle = el('button', {
      class: 'ms-switch', type: 'button', 'aria-checked': enabled ? 'true' : 'false',
      'aria-label': enabled ? `停用规则 ${rule.name}` : `启用规则 ${rule.name}`,
      onclick: async () => {
        rule.enabled = !enabled
        await saveRules()
      },
    })
    const libraries = rule.libraryIds && rule.libraryIds.length
      ? rule.libraryIds.map((id) => (state.libraries.find((lib) => lib.id === id) || {}).name || id).join('、')
      : '全部媒体库'
    return el('div', { class: 'ms-rule' },
      el('div', { class: 'ms-rule-top' }, toggle, el('span', { class: 'ms-rule-name', text: rule.name })),
      el('div', { class: 'ms-rule-meta' },
        el('span', { text: rule.include && rule.include.length ? `包含：${rule.include.join('、')}` : '包含：全部' }),
        rule.exclude && rule.exclude.length ? el('span', { text: `排除：${rule.exclude.join('、')}` }) : null,
        el('span', { text: `季：${rule.seasons || '全部'}` }),
        rule.status === 'ongoing' ? el('span', { text: '只看在播' }) : null,
        rule.status === 'ended' ? el('span', { text: '只看完结' }) : null,
        el('span', { text: `至少缺 ${rule.minMissing || 1} 集` }),
        el('span', { text: libraries })),
      el('div', { class: 'ms-rule-actions' },
        el('button', {
          class: 'ms-btn ms-btn-sm', type: 'button', text: '编辑',
          onclick: () => openRule(rule),
        }),
        el('button', {
          class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '删除',
          onclick: async () => {
            state.rules = state.rules.filter((item) => item.id !== rule.id)
            await saveRules()
            showToast('已删除规则')
          },
        })))
  }

  // 规则编辑做成弹窗，新增时可以直接挑一条现成规则当模板。
  function ruleModal(rule) {
    const mask = el('div', { class: 'ms-modal' })
    const close = () => closeModal(mask, () => { state.editing = null; state.rulesOpen = true; render() })
    mask.addEventListener('click', (event) => {
      if (event.target === mask) close()
    })

    const nameInput = el('input', { type: 'text', value: rule.name || '', placeholder: '例如 订阅规则', 'aria-label': '规则名称' })
    const includeInput = el('input', { type: 'text', value: (rule.include || []).join('，'), placeholder: '多个关键词用逗号分隔，留空表示全部', 'aria-label': '包含关键词' })
    const excludeInput = el('input', { type: 'text', value: (rule.exclude || []).join('，'), placeholder: '命中这些词的剧集跳过', 'aria-label': '排除关键词' })
    const seasonsInput = el('input', { type: 'text', value: rule.seasons || '', placeholder: '如 1-3,5；留空表示全部季', 'aria-label': '季范围' })
    const minInput = el('input', { type: 'number', value: String(rule.minMissing || 1), min: '1', max: '50', 'aria-label': '每季至少缺几集' })
    const statusSelect = el('select', { 'aria-label': '剧集状态' },
      el('option', { value: 'all', text: '全部（在播 + 完结）' }),
      el('option', { value: 'ongoing', text: '只在播追更' }),
      el('option', { value: 'ended', text: '只处理已完结' }))
    statusSelect.value = rule.status || 'all'
    const proxyInput = el('input', { type: 'number', value: String(rule.proxyId || ''), min: '0', placeholder: '留空用默认实例', 'aria-label': 'Emby 实例 ID' })
    const enableBox = el('input', { type: 'checkbox', 'aria-label': '启用这条规则' })
    enableBox.checked = rule.enabled !== false
    const librarySelect = el('select', { 'aria-label': '媒体库' },
      el('option', { value: '', text: '全部媒体库' }),
      ...state.libraries.map((lib) => el('option', { value: lib.id, text: `${lib.name}${lib.proxyId ? ` (#${lib.proxyId})` : ''}` })))
    librarySelect.value = (rule.libraryIds && rule.libraryIds[0]) || ''

    const save = el('button', {
      class: 'ms-btn ms-btn-primary ms-btn-sm', type: 'button', text: '保存规则',
      onclick: async () => {
        const next = {
          id: rule.id || `rule_${Date.now().toString(36)}`,
          name: nameInput.value.trim() || '未命名规则',
          enabled: enableBox.checked,
          include: splitWords(includeInput.value),
          exclude: splitWords(excludeInput.value),
          seasons: seasonsInput.value.trim(),
          minMissing: Math.max(1, Math.min(50, Math.round(Number(minInput.value) || 1))),
          status: statusSelect.value || 'all',
          proxyId: Number(proxyInput.value) || 0,
          libraryIds: librarySelect.value ? [librarySelect.value] : [],
          special: false,
        }
        const index = state.rules.findIndex((item) => item.id === next.id)
        if (index >= 0) state.rules[index] = next
        else state.rules.push(next)
        state.editing = null
        state.rulesOpen = true
        await saveRules()
        showToast('规则已保存')
      },
    })

    const card = el('div', { class: 'ms-modal-card' },
      el('div', { class: 'ms-modal-head' },
        el('h2', { text: rule.id ? '编辑规则' : '新增规则' }),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '关闭', onclick: close })))

    const presets = state.rules.filter((item) => item.id && item.id !== rule.id)
    if (!rule.id && presets.length) {
      const bar = el('div', { class: 'ms-presets' })
      bar.appendChild(el('span', { class: 'ms-presets-label', text: '套用已有规则：' }))
      presets.forEach((item) => {
        bar.appendChild(el('button', {
          class: 'ms-preset', type: 'button', text: item.name,
          onclick: () => {
            state.editing = Object.assign({}, item, { id: '', name: item.name })
            render()
          },
        }))
      })
      card.appendChild(bar)
    }

    card.appendChild(el('div', { class: 'ms-form-grid' },
      fieldWrap('规则名称', nameInput),
      fieldWrap('包含关键词', includeInput),
      fieldWrap('排除关键词', excludeInput),
      fieldWrap('季范围', seasonsInput, '留空表示全部季，0 表示特别篇'),
      fieldWrap('每季至少缺几集', minInput),
      fieldWrap('剧集状态', statusSelect),
      fieldWrap('媒体库', librarySelect),
      fieldWrap('Emby 实例 ID', proxyInput)))
    card.appendChild(el('div', { class: 'ms-checks' }, el('label', { class: 'ms-check' }, enableBox, '启用这条规则')))
    card.appendChild(el('div', { class: 'ms-form-foot' },
      el('span', { class: 'ms-hint', text: '关键词按剧集名称包含匹配' }),
      el('div', { class: 'ms-head-actions' },
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '取消', onclick: close }),
        save)))
    mask.appendChild(card)
    return mask
  }

  function fieldWrap(label, control, hint) {
    return el('div', { class: 'ms-field' }, el('label', { text: label }), control, hint ? el('span', { class: 'ms-hint', text: hint }) : null)
  }

  function splitWords(text) {
    return String(text || '').split(/[,，\s]+/).map((word) => word.trim()).filter(Boolean)
  }

  async function saveRules() {
    try {
      await ctx.storage.set(KEYS.rules, state.rules)
      render()
    } catch (error) {
      showToast(`保存规则失败：${error.message}`)
    }
  }

  /* ---------- 订阅 ---------- */

  function viewSubs() {
    const frag = document.createDocumentFragment()
    if (!state.subs.length) {
      const empty = el('div', { class: 'ms-card' },
        el('div', { class: 'ms-card-title' }, el('h2', { text: '订阅中的季（0）' })),
        el('div', { class: 'ms-empty', text: '还没有由本插件创建的订阅' }))
      frag.appendChild(empty)
      return frag
    }
    const waiting = unairedRows()
    const aired = state.subs.filter((sub) => !isUnaired(sub))
    if (waiting.length) {
      const waitCard = el('div', { class: 'ms-card' })
      waitCard.appendChild(el('div', { class: 'ms-card-title' }, el('h2', { text: '未播出（' + waiting.length + '）' })))
      const waitList = el('div', { class: 'ms-recent ms-cols2' })
      waiting.forEach((row) => waitList.appendChild(unairRow(row, row.sub || null)))
      waitCard.appendChild(waitList)
      frag.appendChild(waitCard)
    }
    const pendingCount = aired.filter((sub) => Boolean(sub.needed)).length
    const doneCount = aired.length - pendingCount
    const card = el('div', { class: 'ms-card' },
      el('div', { class: 'ms-card-title' }, el('h2', { text: `订阅中的季（${aired.length}）` }),
        el('span', { class: 'ms-sub', text: `${pendingCount} 缺集中 · ${doneCount} 已齐全` })))
    card.appendChild(subList(aired, false))
    frag.appendChild(card)
    return frag
  }

  function subList(subs, showAir) {
    const list = el('div', { class: 'ms-recent ms-list' })
    if (!subs.length) {
      list.appendChild(el('div', { class: 'ms-empty', text: showAir ? '没有未播出的季' : '没有已开播的缺集订阅' }))
      return list
    }
    subs.forEach((sub) => {
      const tone = sub.state === '已齐全' ? 'ok' : 'info'
      list.appendChild(el('div', { class: 'ms-recent-row' },
        posterBox(sub),
        el('div', { class: 'ms-recent-main' },
          el('div', { class: 'ms-recent-top' },
            el('strong', { class: 'ms-recent-title', text: `${sub.title || '—'} ${seasonLabel(sub.season)}` }),
            el('span', { class: `ms-tag ms-tag-${tone}`, text: sub.state || '进行中' })),
          el('span', { class: 'ms-recent-sub', text: showAir ? `开播 ${airDateOf(sub) || '待定'}` : `${sub.needed ? `缺 ${sub.needed}` : '无待补集'}${sub.rule ? ` · 规则 · ${sub.rule}` : ''}` }),
          el('span', { class: 'ms-recent-time', text: showAir ? (sub.rule ? `规则 · ${sub.rule}` : '') : `更新 ${shortTime(sub.checked_at || sub.created_at)}` })),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '取消', onclick: () => cancelSub(sub) })))
    })
    return list
  }

  // 取消订阅前先确认，避免手滑点掉。
  function confirmModal(sub) {
    const mask = el('div', { class: 'ms-modal' })
    const close = () => closeModal(mask, () => { state.confirm = null; render() })
    mask.addEventListener('click', (event) => { if (event.target === mask) close() })
    const card = el('div', { class: 'ms-modal-card ms-confirm-card' },
      el('div', { class: 'ms-modal-head' },
        el('h2', { text: '取消这条订阅？' }),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '关闭', onclick: close })),
      el('p', { class: 'ms-hint', text: `${sub.title || ''} ${seasonLabel(sub.season)}` }),
      el('p', { class: 'ms-hint', text: '会删掉宿主订阅池里的这一季，重新扫描可能再订回来。' }),
      el('div', { class: 'ms-modal-actions' },
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '再想想', onclick: close }),
        el('button', {
          class: 'ms-btn ms-btn-sm ms-btn-danger', type: 'button', text: '确认取消',
          onclick: async () => { closeModal(mask, async () => { state.confirm = null; await cancelSub(sub) }) },
        })))
    mask.appendChild(card)
    return mask
  }

  async function cancelSub(sub) {
    try {
      if (sub.pool_id) await ctx.api.delete(`/api/subscribe/pool/intents/${encodeURIComponent(sub.pool_id)}`)
      state.subs = state.subs.filter((item) => item.key !== sub.key)
      state.history = [{
        at: new Date().toISOString(), key: sub.key, title: sub.title, season: sub.season,
        poster_path: sub.poster_path, action: 'dropped', label: '已取消', rule: sub.rule, note: '在插件页面取消',
      }].concat(state.history).slice(0, 200)
      await ctx.storage.set(KEYS.subs, state.subs)
      await ctx.storage.set(KEYS.history, state.history)
      showToast('已取消订阅')
      render()
    } catch (error) {
      showToast(`取消失败：${error.message}`)
    }
  }

  /* ---------- 记录 ---------- */

  async function clearHistory() {
    try {
      state.history = []
      await ctx.storage.set(KEYS.history, [])
      showToast('记录已清空')
      render()
    } catch (error) {
      showToast(`清空失败：${error.message}`)
    }
  }

  function recordsModal() {
    const mask = el('div', { class: 'ms-modal' })
    const close = () => closeModal(mask, () => { state.recordsOpen = false; render() })
    mask.addEventListener('click', (event) => {
      if (event.target === mask) close()
    })
    const body = el('div')
    const head = el('div', { class: 'ms-modal-head' },
      el('h2', { text: `运行记录（${state.history.length}）` }),
      el('div', { class: 'ms-head-actions' },
        historyClearBtn(),
        el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '关闭', onclick: close })))
    const card = el('div', { class: 'ms-modal-card ms-records-card' }, head, body)
    if (!state.history.length) {
      body.appendChild(el('div', { class: 'ms-empty', text: '暂无记录' }))
    } else {
      state.history.slice(0, 120).forEach((item) => {
        const cover = item.poster_path || item.poster_url || coverOf(item)
        body.appendChild(el('div', { class: 'ms-record' },
          posterBox({ poster_path: cover, poster_url: item.poster_url, title: item.title }, 'ms-poster ms-record-poster'),
          el('span', { class: 'ms-record-time', text: shortTime(item.at) }),
          el('div', { class: 'ms-record-main' },
            titleNode({ tmdb_id: tmdbOf(item) }, item.title, item.season, 'ms-record-title'),
            el('div', {
              class: 'ms-record-sub',
              text: [item.rule ? `规则 · ${item.rule}` : '', (item.needed || item.episodes) ? `缺 ${item.needed || item.episodes}` : '', item.note || item.detail || item.error || ''].filter(Boolean).join(' · '),
            })),
          el('span', { class: `ms-tag ms-tag-${ACTION_TONE[item.action] || 'muted'}`, text: item.label || ACTION_LABEL[item.action] || '记录' })))
      })
    }
    mask.appendChild(card)
    return mask
  }

  function historyClearBtn() {
    const clearBtn = el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '清空' })
    let armed = false
    let timer = 0
    clearBtn.addEventListener('click', () => {
      if (!armed) {
        armed = true
        clearBtn.textContent = '再点一次清空'
        timer = setTimeout(() => { armed = false; clearBtn.textContent = '清空' }, 4000)
        return
      }
      clearTimeout(timer)
      clearHistory()
    })
    return state.history.length ? clearBtn : null
  }

  function viewRecords() {
    const head = el('div', { class: 'ms-card-title' }, el('h2', { text: `运行记录（${state.history.length}）` }))
    if (state.history.length) {
      const clearBtn = el('button', { class: 'ms-btn ms-btn-sm ms-btn-ghost', type: 'button', text: '清空' })
      let armed = false
      let timer = 0
      clearBtn.addEventListener('click', () => {
        if (!armed) {
          armed = true
          clearBtn.textContent = '再点一次清空'
          timer = setTimeout(() => { armed = false; clearBtn.textContent = '清空' }, 4000)
          return
        }
        clearTimeout(timer)
        clearHistory()
      })
      head.appendChild(clearBtn)
    }
    const card = el('div', { class: 'ms-card' }, head)
    if (!state.history.length) {
      card.appendChild(el('div', { class: 'ms-empty', text: '暂无记录' }))
      return card
    }
    const list = el('div', {})
    state.history.slice(0, 80).forEach((item) => {
      const cover = item.poster_path || item.poster_url || coverOf(item)
      list.appendChild(el('div', { class: 'ms-record' },
        posterBox({ poster_path: cover, poster_url: item.poster_url, title: item.title }, 'ms-poster ms-record-poster'),
        el('span', { class: 'ms-record-time', text: shortTime(item.at) }),
        el('div', { class: 'ms-record-main' },
          titleNode({ tmdb_id: tmdbOf(item) }, item.title, item.season, 'ms-record-title'),
          el('div', {
            class: 'ms-record-sub',
            text: [item.rule ? `规则 · ${item.rule}` : '', (item.needed || item.episodes) ? `缺 ${item.needed || item.episodes}` : '', item.note || item.detail || item.error || ''].filter(Boolean).join(' · '),
          })),
        el('span', { class: `ms-tag ms-tag-${ACTION_TONE[item.action] || 'muted'}`, text: item.label || ACTION_LABEL[item.action] || '记录' })))
    })
    card.appendChild(list)
    return card
  }

  async function toggleConfig(key, value) {
    const next = normalizeConfig(Object.assign({}, state.config, { [key]: value }))
    try {
      state.config = next
      await ctx.storage.set(KEYS.config, next)
      render()
      showToast(value ? '自动运行已开启' : '自动运行已关闭')
    } catch (error) {
      showToast(`保存失败：${error.message}`)
    }
  }

  load(false)

  return () => {
    clearTimeout(toastTimer)
    element.replaceChildren()
  }
}

const ACTION_LABEL = {
  created: '已订阅', subscribed: '已订阅', merged: '已合并', updated: '已更新',
  failed: '失败', error: '失败', skipped: '已跳过', ignored: '已忽略',
  dropped: '已移除', removed: '已移除', pruned: '已移除', empty: '库内无集',
  complete: '完结',
}
const ACTION_TONE = {
  created: 'info', subscribed: 'info', merged: 'ok', updated: 'ok',
  failed: 'warn', error: 'warn', skipped: 'muted', ignored: 'muted',
  dropped: 'muted', removed: 'muted', pruned: 'muted', empty: 'muted',
  complete: 'ok',
}
