import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { clamp, settings, type Settings, type Action, type Recording } from './model.js'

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
export type ScreenFrame = { timestamp: number; data: Uint8Array }
type Compositor = { width: number; height: number; frames: ScreenFrame[] }
function readEvents(bytes: Uint8Array, compositor?: Compositor): Page[] {
  let epoch = 0
  const pages = new Map<string, Shot[]>()
  const inputs = new Map<string, Input>()
  for (const line of strFromU8(bytes).split('\n')) {
    if (!line.trim()) continue
    const e = JSON.parse(line)
    if (
      e.type === 'context-options' &&
      Number.isFinite(e.wallTime) &&
      Number.isFinite(e.monotonicTime)
    )
      epoch = e.wallTime - e.monotonicTime
    if (e.type === 'screencast-frame') {
      const key = e.file ?? 'resources/' + e.sha1
      if (typeof key !== 'string' || !picture.test(key) || !Number.isFinite(e.timestamp)) continue
      const shots = pages.get(e.pageId) ?? []
      const paintTime = e.frameSwapWallTime - epoch
      // Browser paint and trace event delivery run on different clocks.
      const at = epoch && Math.abs(paintTime - e.timestamp) < 1000 ? paintTime : e.timestamp
      shots.push({ at, key, width: e.width, height: e.height })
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
  if (compositor) {
    if (!epoch) throw new Error('The Playwright trace has no clock reference')
    const shots = compositor.frames.map(({ timestamp }, i) => ({
      at: timestamp - epoch,
      key: 'live/' + i,
      width: compositor.width,
      height: compositor.height,
    }))
    return [{ shots, inputs: [...inputs.values()] }]
  }
  return [...pages].map(([id, shots]) => ({
    shots,
    inputs: [...inputs.values()].filter((i) => !i.page || i.page === id),
  }))
}

export function parseTrace(
  bytes: Uint8Array,
  compositor?: Compositor,
): Recording & { config?: Settings } {
  if (bytes.length > maxBytes) throw new Error('Trace is larger than 128 MiB')
  let expanded = 0,
    count = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (f.name === 'take.json' && f.originalSize < 1024 * 1024) return true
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
  if (compositor) compositor.frames.forEach((frame, i) => (files['live/' + i] = frame.data))
  const pages = Object.keys(files)
    .filter((k) => k.endsWith('.trace'))
    .flatMap((k) => readEvents(files[k], compositor))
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
  const config = files['take.json']
    ? settings(JSON.parse(strFromU8(files['take.json'])))
    : undefined
  const firstInput = inputs.reduce((at, i) => Math.min(at, i.at), Infinity)
  while (
    !config &&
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
  return { frames, actions, images, width, height, duration, config }
}

// A portable project contains all original screen frames (even outside a trim),
// pointer geometry and edit settings. It never embeds the input archive.
export function saveProject(source: Recording, config: Settings) {
  const { width, height } = source
  const files: Record<string, Uint8Array> = {
    'take.json': strToU8(JSON.stringify(settings(config))),
  }
  if (files['take.json'].length >= 1024 * 1024) throw new Error('Project settings exceed 1 MiB')
  const events: string[] = []
  const keys = new Map<string, string>()
  for (const { key, at } of source.frames) {
    if (!keys.has(key)) {
      const file = 'screencast/' + keys.size + '.jpeg'
      keys.set(key, file)
      files[file] = source.images.get(key)!
    }
    events.push(
      JSON.stringify({
        type: 'screencast-frame',
        pageId: 'clip',
        timestamp: at,
        file: keys.get(key),
        width,
        height,
      }),
    )
  }
  for (const [callId, { at, x, y, kind }] of source.actions.entries()) {
    events.push(
      JSON.stringify({ type: 'before', method: kind, startTime: at, callId }),
      JSON.stringify({ type: 'input', callId, point: { x: x * width, y: y * height } }),
    )
  }
  files['clip.trace'] = strToU8(events.join('\n'))
  const zip = zipSync(files, { level: 0 })
  if (zip.length > maxBytes) throw new Error('Project exceeds the 128 MiB import limit')
  return zip
}
