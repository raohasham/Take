import { strFromU8, unzipSync } from 'fflate'
import { clamp, type Action, type Recording } from './model.js'

const MB = 1024 * 1024
export const maxBytes = 128 * MB
type Input = { at: number; method: string; page?: string; x?: number; y?: number }
type Shot = { at: number; key: string; width: number; height: number }
type Page = { shots: Shot[]; inputs: Input[] }
const clicks = ['click', 'dblclick', 'tap', 'check', 'uncheck', 'mouseClick', 'mouseDblClick']
const methods = new Set([
  ...clicks,
  'hover',
  'fill',
  'type',
  'focus',
  'selectOption',
  'pressSequentially',
])
const picture = /^(?:resources|screencast)\/[\w@.-]+\.jpe?g$/

// Parse only the event stream and screen pixels. Never extract paths, evaluate
// selectors, or carry the DOM, request bodies or typed text into the edit.
function readEvents(bytes: Uint8Array): Page[] {
  const pages = new Map<string, Shot[]>()
  const inputs = new Map<string, Input>()
  for (const line of strFromU8(bytes).split('\n')) {
    if (!line.trim()) continue
    const e = JSON.parse(line)
    if (e.type === 'screencast-frame') {
      const key = e.file ?? 'resources/' + e.sha1
      if (typeof key !== 'string' || !picture.test(key) || !Number.isFinite(e.timestamp)) continue
      const shots = pages.get(e.pageId) ?? []
      shots.push({ at: e.timestamp, key, width: e.width, height: e.height })
      pages.set(e.pageId, shots)
    }
    if (e.type === 'before' && methods.has(e.method)) {
      inputs.set(e.callId, {
        at: e.startTime,
        method: e.method,
        page: e.pageId,
        x: e.params?.x,
        y: e.params?.y,
      })
    }
    if (e.type === 'frame-snapshot') {
      const input = inputs.get(e.snapshot?.callId)
      if (input) input.page = e.snapshot.pageId
    }
    const input = inputs.get(e.callId)
    if (!input) continue
    if (e.type === 'input' || e.type === 'after') {
      const box = e.box
      input.x = e.point?.x ?? input.x ?? (box && box.x + box.width / 2)
      input.y = e.point?.y ?? input.y ?? (box && box.y + box.height / 2)
    }
    if (e.type === 'log' && input.x === undefined && Number.isFinite(e.time)) input.at = e.time
  }
  return [...pages].map(([id, shots]) => ({
    shots,
    inputs: [...inputs.values()].filter((i) => !i.page || i.page === id),
  }))
}

export function parseTrace(bytes: Uint8Array): Recording {
  if (bytes.length > maxBytes) throw new Error('Trace is larger than 128 MiB')
  let expanded = 0,
    count = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        const trace = /^[\w.-]+\.trace$/.test(f.name) && f.name !== 'test.trace'
        if (!trace && !picture.test(f.name)) return false
        expanded += f.originalSize
        if (++count > 12000 || f.originalSize > (trace ? 48 : 12) * MB || expanded > 256 * MB)
          throw new Error('Trace exceeds unpacking limits')
        return true
      },
    })
  } catch (e) {
    if (e instanceof Error && e.message.includes('limits')) throw e
    throw new Error('Cannot open this ZIP. Choose a Playwright trace.zip.')
  }
  const pages = Object.keys(files)
    .filter((k) => k.endsWith('.trace'))
    .flatMap((k) => readEvents(files[k]))
  const page = pages.sort((a, b) => b.shots.length - a.shots.length)[0]
  if (!page)
    throw new Error('No screenshots in this trace. Record with playwright test --trace on.')
  const { shots, inputs } = page
  shots.sort((a, b) => a.at - b.at)
  const { width, height } = shots[0]
  if (![width, height].every((x) => Number.isInteger(x) && x > 0 && x <= 16384))
    throw new Error('Invalid trace viewport')
  const images = new Map<string, Uint8Array>()
  for (const { key } of shots) {
    const data = files[key]
    if (!data || data[0] !== 255 || data[1] !== 216)
      throw new Error('Missing or invalid JPEG in trace')
    images.set(key, data)
  }
  // Skip initial blank frames and early low-detail placeholders on page load.
  const firstInput = Math.min(...inputs.map((i) => i.at), Infinity)
  while (
    shots.length > 1 &&
    shots[1].at <= firstInput &&
    (files[shots[0].key].length < 5000 || shots[1].at - shots[0].at < 650) &&
    files[shots[1].key].length > files[shots[0].key].length * 1.4
  )
    shots.shift()
  const zero = shots[0].at
  const frames = shots.map(({ at, key }) => ({ at: at - zero, key }))
  const actions: Action[] = []
  for (const { method, at, x, y } of inputs) {
    if (x == null || y == null || ![x, y, at].every(Number.isFinite)) continue
    actions.push({
      at: Math.max(0, at - zero),
      x: clamp(x / width),
      y: clamp(y / height),
      kind: clicks.includes(method) ? 'click' : method === 'hover' ? 'hover' : 'focus',
    })
  }
  actions.sort((a, b) => a.at - b.at)
  const duration = Math.max(frames.at(-1)!.at, actions.at(-1)?.at ?? 0) + 650
  if (duration > 86400000) throw new Error('Invalid trace duration')
  return { frames, actions, images, width, height, duration }
}
