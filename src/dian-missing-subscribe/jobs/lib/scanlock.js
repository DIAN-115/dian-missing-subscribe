// 跨触发源的扫描/核对互斥锁。
// 定时 scan、媒体库事件 hook、120 秒监听 watch 三个入口都会启动同一份重逻辑，
// 宿主只按 job_id 防重叠，跨 job 并不互斥；这里在插件 KV 上再加一把锁，
// 避免两轮「扫描 + 核对」并发跑起来压垮运行时、把在飞的账本写坏。
const LOCK_KEY = 'scan_lock'
// 长于任何单轮可能的耗时；进程被打断后靠这个 TTL 自动回收死锁。
const LOCK_TTL_MS = 25 * 60 * 1000

function now() {
  return Date.now()
}

// 抢锁。返回 { locked: true } 表示已有别的实例在跑，本轮应跳过；
// { locked: false } 表示抢到锁，可以继续。
export async function acquireScanLock(ctx, owner) {
  const myself = String(owner || 'unknown')
  let existing = null
  try {
    existing = await ctx.storage.get(LOCK_KEY)
  } catch (error) {
    existing = null
  }
  if (existing && typeof existing === 'object' && Number(existing.at) > 0) {
    const fresh = now() - Number(existing.at) < LOCK_TTL_MS
    if (fresh && String(existing.owner || '') !== myself) {
      return { locked: true, owner: existing.owner || '' }
    }
  }
  try {
    await ctx.storage.set(LOCK_KEY, { at: now(), owner: myself })
  } catch (error) {
    // 锁写入失败不阻断业务：退回不互斥，把原因留在结果里。
    return { locked: false, error: String((error && error.message) || error) }
  }
  // 回读确认没被别的并发实例抢先占去。
  let back = null
  try {
    back = await ctx.storage.get(LOCK_KEY)
  } catch (error) {
    back = null
  }
  if (back && typeof back === 'object' && String(back.owner || '') !== myself) {
    return { locked: true, owner: back.owner || '' }
  }
  return { locked: false }
}

// 释放锁。只清自己持有的锁；owner 为空时直接清，收尾异常不向外抛。
export async function releaseScanLock(ctx, owner) {
  const myself = String(owner || 'unknown')
  try {
    const cur = await ctx.storage.get(LOCK_KEY)
    if (cur && (!owner || String(cur.owner || '') === myself)) {
      await ctx.storage.remove(LOCK_KEY)
    }
  } catch (error) {
    // 释放失败交给 TTL 过期回收，不打断收尾流程。
  }
}
