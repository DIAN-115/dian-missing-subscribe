// 中断恢复判据：检查点分「建订前 / 已提交」两阶段。
// 扫描、监听、事件三个入口共用同一套口径，避免监听任务被宿主回收后背待核对锁。
export function classifyCheckpoint(checkpoint) {
  // 已确认跑完：直接收口。
  if (checkpoint && checkpoint.done) return { action: 'complete', result: checkpoint.result || null }
  // 还没起步：续跑。
  if (!checkpoint || !checkpoint.started) return { action: 'resume' }
  // 还没真正提交过订阅：中断只发生在读数/比对阶段，重跑幂等，池子与账本已有判断，建订还有 409 防重，直接续跑。
  if (checkpoint.committed !== true) return { action: 'resume' }
  // 已有外部写可能在飞：不盲目重建，交人工核对。
  return { action: 'attention' }
}
