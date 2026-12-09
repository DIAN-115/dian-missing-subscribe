// 宿主整理/缺集管理跑完会发 library_* 事件，收到就补一轮扫描。
import { KEYS, normalizeConfig } from './lib/state.js'
import { run as runScan } from './scan.js'

const LAST = 'hook_run'

export async function run(ctx, input) {
  const config = normalizeConfig(await ctx.storage.get(KEYS.config))
  if (!config.autoRun) return { skipped: 'auto_run_off' }

  // 缺集管理可能连续触发，60 秒内只认第一次
  const last = Date.parse(String((await ctx.storage.get(LAST)) || ''))
  if (Number.isFinite(last) && Date.now() - last < 180000) return { skipped: 'cooling' }
  await ctx.storage.set(LAST, new Date().toISOString())

  const type = String((input && input.type) || 'library_missing_scan')
  const title = String((input && input.title) || '')
  await ctx.task.log(`宿主缺集管理更新（${type}${title ? '：' + title : ''}），立即扫描`)
  return runScan(ctx, { trigger: '缺集管理触发' })
}

// 中断后核对：与 scan 一致——已完成则收口，未起步则续跑，起步未完成交人工核对，不盲目重建订阅。
export async function recover(ctx, checkpoint) {
  if (checkpoint && checkpoint.done) return { action: 'complete', result: checkpoint.result || null }
  if (!checkpoint || !checkpoint.started) return { action: 'resume' }
  return { action: 'attention' }
}
