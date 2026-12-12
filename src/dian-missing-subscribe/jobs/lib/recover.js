// 中断恢复判据：扫描、监听、事件、核对四个入口共用同一套口径。
// 这些入口的重跑是幂等的：池里已有同季订阅会被宿主 409 挡下，账本按 key 去重覆盖，
// 集数由后续核对轮校正；撤订/改集为覆盖或幂等删除，重复执行无害。
// 因此除「已确认跑完」直接收口外，其余一律自动续跑，
// 不再因被宿主回收而挂待核对锁、阻塞同类型自动运行。
export function classifyCheckpoint(checkpoint) {
  // 已确认跑完：直接收口。
  if (checkpoint && checkpoint.done) return { action: 'complete', result: checkpoint.result || null }
  // 未起步、建订前、已提交后被中断：统一续跑，重跑幂等。
  return { action: 'resume' }
}
