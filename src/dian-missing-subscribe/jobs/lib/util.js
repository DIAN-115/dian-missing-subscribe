// 小工具：并发映射（保序），用来把逐条串行的网络请求压成并行。
export async function mapLimit(items, limit, worker) {
  const list = Array.isArray(items) ? items : []
  const size = Math.max(1, Math.min(Number(limit) || 1, list.length || 1))
  const results = new Array(list.length)
  let cursor = 0
  const runners = []
  for (let i = 0; i < size; i += 1) {
    runners.push((async () => {
      while (cursor < list.length) {
        const index = cursor
        cursor += 1
        results[index] = await worker(list[index], index)
      }
    })())
  }
  await Promise.all(runners)
  return results
}
