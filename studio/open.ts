import type { parseTrace } from '../src/trace'

export async function openArchive(bytes: ArrayBuffer, signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./open.worker.ts', import.meta.url), { type: 'module' })
  let abort: () => void
  try {
    return await new Promise<ReturnType<typeof parseTrace>>((resolve, reject) => {
      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.source)
      worker.onerror = (e) => reject(new Error(e.message || 'Could not start the trace reader.'))
      worker.postMessage(bytes, [bytes])
    })
  } finally {
    signal.removeEventListener('abort', abort!)
    worker.terminate()
  }
}
