export type Frame = { at: number; key: string }
export type Action = { at: number; x: number; y: number; kind: 'click' | 'focus' | 'hover' }
export type Recording = {
  width: number
  height: number
  duration: number
  frames: Frame[]
  actions: Action[]
  images: Map<string, Uint8Array>
}

export const themes = {
  dusk: ['#392897', '#8962ee', '#ff9698', '#ffe4a0'],
  tide: ['#002f64', '#0089c2', '#52e4e2', '#dcffcd'],
  bloom: ['#7c164e', '#ed527c', '#ff986a', '#ffe5ab'],
  moss: ['#0c352d', '#37866b', '#a1cf74', '#f7f5a0'],
  iris: ['#1e1756', '#5042dc', '#848aff', '#ffc5ff'],
  ember: ['#610a28', '#df3924', '#ff8c1b', '#ffe988'],
  slate: ['#161820', '#383a46', '#6e748b', '#a0a4be'],
  paper: ['#c7c9ce', '#dcdee4', '#f2f1f4', '#ffffff'],
}
export const aspectRatios = ['16:9', '4:3', '1:1', '9:16', 'auto'] as const
export const defaults = {
  theme: 'dusk' as keyof typeof themes | `#${string}`,
  aspect: '16:9' as (typeof aspectRatios)[number],
  padding: 9,
  radius: 14,
  shadow: 55,
  chrome: true,
  cursor: true,
  ripple: true,
  cursorSize: 1,
  zoom: 1.35,
  speed: 1,
  maxPause: 2.5,
  start: 0,
  end: 1,
}
export type Settings = typeof defaults

export function settings(input: unknown): Settings {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected a settings object')
  const result = { ...defaults }
  const ranges: Record<string, number[]> = {
    padding: [0, 30],
    radius: [0, 48],
    shadow: [0, 100],
    zoom: [1, 2.5],
    cursorSize: [0.5, 2],
    speed: [0.25, 3],
    maxPause: [0, 15],
    start: [0, 1],
    end: [0, 1],
  }
  for (const [key, value] of Object.entries(input)) {
    if (!Object.hasOwn(result, key)) throw new Error('Unknown setting: ' + key)
    const range = ranges[key]
    if (
      typeof value !== typeof defaults[key as keyof Settings] ||
      (range && (!Number.isFinite(value) || value < range[0] || value > range[1])) ||
      (key === 'theme' && !Object.hasOwn(themes, value) && !/^#[0-9a-f]{6}$/i.test(value)) ||
      (key === 'aspect' && !aspectRatios.includes(value))
    )
      throw new Error('Invalid value for ' + key)
    Object.assign(result, { [key]: value })
  }
  if (result.start >= result.end) throw new Error('Trim start must be before end')
  return result
}

export type Timeline = Pick<Recording, 'frames' | 'actions' | 'duration'>
export const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n))

// Pace rapid automated inputs for a human viewer. Pin each interaction to the
// same edit point as its source pixels, even across a cut or speed change.
export function timeline(source: Recording, config: Settings): Timeline {
  const anchors = [0, ...source.actions.map((a) => a.at), source.duration]
  const edited = [0]
  for (let i = 1; i < anchors.length; i++) {
    const gap = anchors[i] - anchors[i - 1]
    const minimum = i === 1 || i === anchors.length - 1 ? 1200 : 900
    edited.push(
      edited[i - 1] + Math.max(minimum, Math.min(gap, config.maxPause * 1000 || Infinity)),
    )
  }
  const total = edited.at(-1)!
  const begin = total * config.start
  const duration = (total * (config.end - config.start)) / config.speed
  const at = (time: number) => (time - begin) / config.speed
  const actions = source.actions.map((a, i) => ({ ...a, at: at(edited[i + 1]) }))
  let i = 1
  const frames = source.frames.map((frame) => {
    while (i < anchors.length - 1 && anchors[i] < frame.at) i++
    const gap = anchors[i] - anchors[i - 1]
    const target = edited[i] - edited[i - 1]
    const t = frame.at - anchors[i - 1]
    // Retain the response to the last action and the lead-in to the next.
    const offset =
      gap > target
        ? clamp(t - clamp(t - target / 2, 0, gap - target), 0, target)
        : i === 1
          ? target - gap + t
          : t
    return { ...frame, at: at(edited[i - 1] + offset) }
  })
  return { frames, actions, duration }
}
export function indexAt(items: { at: number }[], time: number) {
  let low = 0,
    high = items.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (items[mid].at <= time) low = mid + 1
    else high = mid
  }
  return low - 1
}

export function dimensions(recording: Recording, config: Settings, size: number) {
  const [x, y] =
    config.aspect === 'auto'
      ? [recording.width, recording.height]
      : config.aspect.split(':').map(Number)
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2)
  return { width: even((size * x) / Math.max(x, y)), height: even((size * y) / Math.max(x, y)) }
}
