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
  sand: ['#ad9681', '#ccb8a3', '#efdfc7', '#fff5ea'],
  carbon: ['#0a0c10', '#202329', '#343941', '#515860'],
  lagoon: ['#083a45', '#127e7f', '#66b8ad', '#e5f6c5'],
  clay: ['#612220', '#a6452a', '#d0774e', '#f3af83'],
  paper: ['#c7c9ce', '#dcdee4', '#f2f1f4', '#ffffff'],
}
export const aspectRatios = ['16:9', '4:3', '1:1', '9:16', '4:5', '3:2', '21:9', 'auto'] as const
export type ShotEdit = { zoom?: number; caption?: string; x?: number; y?: number }
export const choices = {
  camera: ['smart', 'fit', 'pulse'],
  easing: ['cinematic', 'smooth', 'linear'],
  cursorStyle: ['arrow', 'dot', 'ring'],
  barStyle: ['light', 'dark', 'glass'],
  pacing: ['guided', 'original'],
  quality: ['compact', 'balanced', 'high'],
} as const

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
  zoom: 1.16,
  camera: 'smart' as (typeof choices.camera)[number],
  easing: 'cinematic' as (typeof choices.easing)[number],
  zoomIn: 0.82,
  hold: 0.55,
  zoomOut: 0.95,
  travel: 0.72,
  hideIdle: 1.5,
  cursorStyle: 'arrow' as (typeof choices.cursorStyle)[number],
  cursorColor: '#ffffff',
  rippleColor: '#ffffff',
  barStyle: 'light' as (typeof choices.barStyle)[number],
  border: 1,
  pacing: 'guided' as (typeof choices.pacing)[number],
  quality: 'balanced' as (typeof choices.quality)[number],
  leadIn: 0,
  leadOut: 0,
  edits: {} as Record<string, ShotEdit>,
  speed: 1,
  maxPause: 2.5,
  start: 0,
  end: 1,
}
export type Settings = typeof defaults

export const presets: Record<string, Partial<Settings>> = {
  studio: {},
  graphite: {
    theme: 'carbon',
    barStyle: 'dark',
    padding: 7,
    zoom: 1.12,
    camera: 'fit',
    cursorSize: 0.9,
    rippleColor: '#afff7a',
  },
  linen: {
    theme: 'sand',
    chrome: false,
    padding: 8,
    shadow: 30,
    radius: 16,
    zoom: 1.14,
    camera: 'fit',
    cursorStyle: 'dot',
    cursorColor: '#262423',
  },
  focus: {
    theme: 'iris',
    barStyle: 'glass',
    padding: 8,
    zoom: 1.45,
    hold: 0.8,
    zoomIn: 1,
    zoomOut: 1.1,
    hideIdle: 1,
  },
  clean: {
    theme: '#101012',
    aspect: 'auto',
    chrome: false,
    padding: 0,
    shadow: 0,
    radius: 0,
    border: 0,
    zoom: 1,
    ripple: false,
  },
  social: {
    theme: 'bloom',
    aspect: '4:5',
    chrome: false,
    padding: 6,
    zoom: 1.38,
    hideIdle: 1,
    cursorStyle: 'ring',
  },
}
export function preset(name: string) {
  if (!Object.hasOwn(presets, name)) throw new Error('Unknown preset: ' + name)
  return settings(presets[name])
}

function validateEdits(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid edits')
  for (const [index, edit] of Object.entries(value)) {
    if (
      !/^(0|[1-9]\d{0,4})$/.test(index) ||
      !edit ||
      typeof edit !== 'object' ||
      Array.isArray(edit)
    )
      throw new Error('Invalid shot index or edit')
    for (const [key, v] of Object.entries(edit)) {
      if (key === 'caption' && typeof v === 'string' && v.length <= 90) continue
      if (typeof v === 'number' && Number.isFinite(v)) {
        if (key === 'zoom' && v >= 1 && v <= 2.5) continue
        if ((key === 'x' || key === 'y') && v >= 0 && v <= 1) continue
      }
      throw new Error('Invalid ' + key + ' in shot ' + index)
    }
  }
}

export function settings(input: unknown): Settings {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new Error('Expected a settings object')
  const result = { ...defaults }
  const ranges: Record<string, number[]> = {
    zoomIn: [0.1, 2.5],
    hold: [0, 5],
    zoomOut: [0.1, 2.5],
    travel: [0.1, 2.5],
    hideIdle: [0, 10],
    border: [0, 6],
    leadIn: [0, 10],
    leadOut: [0, 10],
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
    if (key === 'edits') validateEdits(value)
    if (
      Object.hasOwn(choices, key) &&
      !(choices[key as keyof typeof choices] as readonly string[]).includes(value)
    )
      throw new Error('Invalid value for ' + key)
    if ((key === 'cursorColor' || key === 'rippleColor') && !/^#[0-9a-f]{6}$/i.test(value))
      throw new Error('Use #rrggbb for ' + key)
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

// Keep source shot numbers stable even if trimming excludes an interaction.
export function inCut(at: number, duration: number, config: Settings) {
  return at >= config.leadIn * 1000 && at <= duration - config.leadOut * 1000
}

// Pace rapid automated inputs for a human viewer. Pin each interaction to the
// same edit point as its source pixels, even across a cut or speed change.
export function timeline(source: Recording, config: Settings): Timeline {
  const original = config.pacing === 'original'
  const anchors = [0, ...source.actions.map((a) => a.at), source.duration]
  const edited = [0]
  for (let i = 1; i < anchors.length; i++) {
    const gap = anchors[i] - anchors[i - 1]
    const minimum = i === 1 || i === anchors.length - 1 ? 1200 : 900
    edited.push(
      edited[i - 1] +
        (original ? gap : Math.max(minimum, Math.min(gap, config.maxPause * 1000 || Infinity))),
    )
  }
  const total = edited.at(-1)!
  const begin = total * config.start
  const duration =
    (total * (config.end - config.start)) / config.speed + 1000 * (config.leadIn + config.leadOut)
  const at = (time: number) => (time - begin) / config.speed + 1000 * config.leadIn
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
  // Hold the actual cut frames in the handles. Off-screen source material
  // must not leak back into the clip through an intro or outro hold.
  const from = config.leadIn * 1000,
    until = duration - config.leadOut * 1000
  const first = Math.max(0, indexAt(frames, from))
  const visible = frames.slice(first, Math.max(first + 1, indexAt(frames, until) + 1))
  visible[0] = { ...visible[0], at: 0 }
  return { frames: visible, actions, duration }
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
