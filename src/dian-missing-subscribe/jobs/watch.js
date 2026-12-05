// 宿主「缺集管理」的数据源就是 Emby 媒体库：库里一有变化就补跑一轮扫描。
// 每 120 秒看一次最新入库的剧集，发现新条目就触发（300 秒内不重复触发）。
import { KEYS, normalizeConfig } from './lib/state.js'
import { run as runScan } from './scan.js'

const SEEN = 'watch_seen'
const LAST = 'watch_run'
const COOLDOWN_MS = 300000

export async function run(ctx) {
  const config = normalizeConfig(await ctx.storage.get(KEYS.config))
  if (!config.autoRun) return { skipped: 'auto_run_off' }

  let items = []
  try {
    const page = await ctx.api.get('/api/plugin-host/emby/items?type=Episode&limit=3&sort_by=date_created&sort_order=desc')
    items = Array.isArray(page && page.items) ? page.items : []
  } catch (error) {
    await ctx.task.log(`读取媒体库失败：${error.message}`)
    return { failed: 'emby' }
  }
  if (!items.length) return { empty: true }

  const mark = `${items[0].id}@${items[0].date_created || ''}`
  const seen = String((await ctx.storage.get(SEEN)) || '')
  if (!seen) {
    await ctx.storage.set(SEEN, mark)
    await ctx.task.log(`已记录媒体库基线 ${mark}`)
    return { seeded: true }
  }
  if (seen === mark) return { unchanged: true }

  await ctx.storage.set(SEEN, mark)
  const last = Date.parse(String((await ctx.storage.get(LAST)) || ''))
  if (Number.isFinite(last) && Date.now() - last < COOLDOWN_MS) return { skipped: 'cooling' }
  await ctx.storage.set(LAST, new Date().toISOString())

  await ctx.task.log(`媒体库有新增：${items[0].series_name || ''} ${mark}`)
  return runScan(ctx, { trigger: '缺集管理触发' })
}

// 中断后核对：与 scan 一致——已完成则收口，未起步则续跑，起步未完成交人工核对，不盲目重建订阅。
export async function recover(ctx, checkpoint) {
  if (checkpoint && checkpoint.done) return { action: 'complete', result: checkpoint.result || null }
  if (!checkpoint || !checkpoint.started) return { action: 'resume' }
  return { action: 'attention' }
}
