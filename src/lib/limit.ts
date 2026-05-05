// Per-key concurrency limiter with optional minimum spacing between starts.
// Used to keep us under each aggregator API's per-IP rate limit when the
// dashboard fans out across 15+ pools.

interface Bucket {
  running: number
  tasks: Array<() => void>
  /** Minimum ms between successive task starts; 0 = no spacing. */
  minIntervalMs: number
  /** Earliest timestamp at which the next task may start. */
  nextAvailableAt: number
}

const queues = new Map<string, Bucket>()

export function configureLimit(key: string, opts: { minIntervalMs?: number }) {
  const bucket = ensureBucket(key)
  if (opts.minIntervalMs != null) bucket.minIntervalMs = Math.max(0, opts.minIntervalMs)
}

function ensureBucket(key: string): Bucket {
  let b = queues.get(key)
  if (!b) {
    b = { running: 0, tasks: [], minIntervalMs: 0, nextAvailableAt: 0 }
    queues.set(key, b)
  }
  return b
}

export function limit<T>(key: string, max: number, fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const bucket = ensureBucket(key)
    const tryStart = () => {
      const wait = Math.max(0, bucket.nextAvailableAt - Date.now())
      const launch = () => {
        bucket.running++
        bucket.nextAvailableAt = Date.now() + bucket.minIntervalMs
        fn()
          .then(resolve, reject)
          .finally(() => {
            bucket.running--
            const next = bucket.tasks.shift()
            if (next) next()
          })
      }
      if (wait > 0) setTimeout(launch, wait)
      else launch()
    }
    if (bucket.running < max) tryStart()
    else bucket.tasks.push(tryStart)
  })
}

/** Sleep for ms, or rejects if signal aborts. */
export function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new Error('aborted'))
    })
  })
}
