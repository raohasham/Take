import {
  clamp,
  indexAt,
  inCut,
  themes,
  type Recording,
  type Settings,
  type Timeline,
} from './model.js'

type Context = CanvasRenderingContext2D
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n))

export function backdrop(c: Context, theme: Settings['theme']) {
  const { width: w, height: h } = c.canvas
  if (theme.startsWith('#')) {
    c.fillStyle = theme
    c.fillRect(0, 0, w, h)
    return
  }
  const [dark, mid, warm, light] = themes[theme as keyof typeof themes]
  c.save()
  c.scale(w, h)
  const base = c.createLinearGradient(0.1, 1, 0.65, -0.1)
  for (const [i, color] of [dark, mid, warm, light].entries()) base.addColorStop(i / 3, color)
  c.fillStyle = base
  c.fillRect(0, 0, 1, 1)
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color + '00')
    c.fillStyle = g
    c.fillRect(0, 0, 1, 1)
  }
  glow(1, 0.93, 0.68, mid)
  glow(-0.1, 0.06, 0.74, mid)
  glow(0.78, 0, 0.55, light)
  glow(0.98, 0.48, 0.45, warm)
  glow(0.18, 1.1, 0.56, dark)
  c.restore()
}

// Camera movement is independent of the pointer. A sequence of nearby actions
// shares one push-in, a single pan and one pull-back.
export function camera(track: Timeline, t: number, s: Settings) {
  const curve = (n: number) => {
    const p = clamp(n)
    return s.easing === 'linear'
      ? p
      : s.easing === 'smooth'
        ? ease(p)
        : p * p * p * (10 + p * (6 * p - 15))
  }
  t = clamp(t, s.leadIn * 1000, track.duration - s.leadOut * 1000)
  const i = indexAt(track.actions, t)
  const visible = (index: number) => {
    const action = track.actions[index]
    return action && inCut(action.at, track.duration, s) ? action : undefined
  }
  const prev = visible(i),
    next = visible(i + 1)
  const home = { x: 0.54, y: 0.63, at: -300 }
  const a = prev ?? home,
    b = next ?? a
  const gap = Math.max(1, b.at - a.at)
  const dx = b.x - a.x,
    dy = b.y - a.y
  const duration = Math.min(
    s.travel * 1000 * (0.58 + 0.65 * Math.min(1, Math.hypot(dx, dy))),
    gap * 0.82,
  )
  const travel = next ? curve(1 + (t - next.at + 42) / duration) : 0
  const arc = 4 * travel * (1 - travel) * 0.075
  const x = clamp(a.x + dx * travel - dy * arc)
  const y = clamp(a.y + dy * travel + dx * arc)
  const age = prev ? t - prev.at : Infinity
  const wait = next ? next.at - t : Infinity
  const left = prev && s.edits[i],
    right = next && s.edits[i + 1]
  const zoomA = (left?.zoom ?? s.zoom) - 1,
    zoomB = (right?.zoom ?? s.zoom) - 1
  const enter = curve(1 - wait / (1000 * s.zoomIn))
  const available =
    prev && !next ? Math.max(1, track.duration - prev.at - s.leadOut * 1000) : Infinity
  const hold = Math.min(s.hold * 1000, available * 0.46)
  const leave = 1 - curve((age - hold) / Math.min(available - hold, s.zoomOut * 1000))
  const pan = prev && next ? curve((t - a.at) / gap) : next ? 1 : 0
  // Isolated actions return to rest. Joined actions interpolate focal points
  // without the rapid breathing effect caused by overlapping zoom envelopes.
  const join = prev && next && s.camera !== 'pulse' ? 1 - ease((gap - 2600) / 1100) : 0
  const continuous = zoomA + (zoomB - zoomA) * pan
  const pulse = zoomA * leave * (1 - enter) + zoomB * enter
  const scale = s.zoom === 1 ? 1 : 1 + pulse * (1 - join) + continuous * join
  const focusX = (left?.x ?? a.x) * (1 - pan) + (right?.x ?? b.x) * pan
  const focusY = (left?.y ?? a.y) * (1 - pan) + (right?.y ?? b.y) * pan
  const opacity =
    !prev && !next
      ? 0
      : s.hideIdle === 0
        ? 1
        : Math.max(1 - ease((age - s.hideIdle * 1000) / 280), ease((duration + 300 - wait) / 290))
  return { x, y, focusX, focusY, scale, opacity, age: prev?.kind === 'click' ? age : Infinity }
}

function pointer(
  c: Context,
  x: number,
  y: number,
  age: number,
  s: Settings,
  unit: number,
  opacity: number,
) {
  c.save()
  c.translate(x, y)
  c.scale(unit * s.cursorSize, unit * s.cursorSize)
  if (s.ripple && age < 540) {
    const p = age / 540
    c.beginPath()
    c.arc(0, 0, 6 + 29 * (1 - (1 - p) ** 3), 0, 2 * Math.PI)
    c.strokeStyle = s.rippleColor
    c.fillStyle = s.rippleColor
    c.lineWidth = 2.1
    c.globalAlpha = 0.95 * (1 - p)
    c.stroke()
    c.globalAlpha = 0.24 * (1 - p)
    c.fill()
  }
  if (s.cursor && opacity > 0) {
    c.globalAlpha = opacity
    const press = age < 230 ? 1 - 0.2 * Math.sin((Math.PI * age) / 230) : 1
    c.scale(press, press)
    c.beginPath()
    if (s.cursorStyle === 'arrow') {
      c.moveTo(0, 0)
      for (const [x, y] of [
        [3, 24],
        [8, 18],
        [14, 28],
        [18, 26],
        [13, 16],
        [22, 15],
      ])
        c.lineTo(x, y)
    } else c.arc(0, 0, s.cursorStyle === 'dot' ? 6 : 11, 0, 2 * Math.PI)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = s.cursorStyle === 'ring' ? 5 : 3.1
    c.strokeStyle = '#0c0d10'
    c.shadowBlur = 4 * unit
    c.shadowOffsetY = 2 * unit
    c.shadowColor = '#0006'
    c.stroke()
    c.shadowColor = 'transparent'
    if (s.cursorStyle === 'ring') {
      c.lineWidth = 2.6
      c.strokeStyle = s.cursorColor
      c.stroke()
    } else {
      c.fillStyle = s.cursorColor
      c.fill()
    }
  }
  c.restore()
}

function caption(c: Context, track: Timeline, s: Settings, t: number) {
  const i = indexAt(track.actions, t)
  const label = s.edits[i]?.caption
  if (!label || !track.actions[i] || !inCut(track.actions[i].at, track.duration, s)) return
  const age = t - track.actions[i].at
  const following = track.actions[i + 1]
  const until = following && inCut(following.at, track.duration, s) ? following.at : track.duration
  const end = Math.min(3000, until - track.actions[i].at)
  const alpha = ease(age / 180) * ease((end - age) / 200)
  if (!alpha) return
  const { width: w, height: h } = c.canvas
  const unit = Math.min(w, h) / 720
  c.save()
  c.globalAlpha = alpha
  c.translate(w / 2, h * 0.925 + (1 - alpha) * 8 * unit)
  const size = 22 * unit
  c.font = '600 ' + size + 'px Arial, sans-serif'
  const lines: string[] = []
  let line = ''
  const limit = w * 0.84
  for (const word of label.trim().split(/\s+/)) {
    const phrase = line ? line + ' ' + word : word
    if (line && c.measureText(phrase).width > limit) {
      lines.push(line)
      line = word
    } else line = phrase
  }
  lines.push(line)
  const width = Math.min(limit, Math.max(...lines.map((text) => c.measureText(text).width)))
  const extra = (lines.length - 1) * size * 1.25
  c.fillStyle = 'rgba(13,14,18,.91)'
  c.beginPath()
  c.roundRect(
    -width / 2 - 19 * unit,
    -24 * unit - extra,
    width + 38 * unit,
    48 * unit + extra,
    12 * unit,
  )
  c.fill()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = 'white'
  lines.forEach((text, i) => c.fillText(text, 0, -extra + i * size * 1.25, width))
  c.restore()
}

export function paint(
  c: Context,
  source: Recording,
  track: Timeline,
  settings: Settings,
  t: number,
  image: CanvasImageSource,
  background?: CanvasImageSource,
) {
  const { width: w, height: h } = c.canvas
  const unit = Math.min(w, h) / 720
  if (background) c.drawImage(background, 0, 0, w, h)
  else backdrop(c, settings.theme)
  const bar = settings.chrome ? 36 : 0
  const pad = 1 - settings.padding / 50
  const winW = Math.min(w, h / (source.height / source.width + bar / 1120)) * pad
  const barH = (winW * bar) / 1120
  const winH = (winW * source.height) / source.width + barH
  const move = camera(track, t, settings)
  const { x, y, age } = move
  const scale =
    settings.camera === 'fit' ? Math.min(move.scale, Math.max(1, 0.966 / pad)) : move.scale
  const offset = (full: number, window: number, focus: number) => {
    const half = (full - window * scale) / 2
    // Keep the window centered when it fits. Pan only inside the available
    // crop so the camera cannot expose an empty strip at the edge.
    const distance = Math.max(0, -half)
    return (1 - 2 * focus) * distance
  }
  const radius = Math.min(settings.radius * unit, winW / 2, winH / 2)
  const px = x * winW,
    py = barH + y * (winH - barH)
  c.save()
  c.translate(w / 2 + offset(w, winW, move.focusX), h / 2 + offset(h, winH, move.focusY))
  c.scale(scale, scale)
  c.translate(-winW / 2, -winH / 2)
  c.beginPath()
  c.roundRect(0, 0, winW, winH, radius)
  if (settings.shadow > 0) {
    c.save()
    c.shadowColor = 'rgba(12,5,23,' + settings.shadow / 100 + ')'
    c.shadowBlur = 42 * unit
    c.shadowOffsetY = 21 * unit
    c.fillStyle = '#14141a'
    c.fill()
    c.restore()
  }
  c.clip()
  if (barH) {
    c.fillStyle =
      settings.barStyle === 'dark'
        ? '#222329'
        : settings.barStyle === 'glass'
          ? '#ffffff90'
          : '#f5f5f7'
    c.fillRect(0, 0, winW, barH + 1)
    for (const [i, color] of ['#ff6058', '#ffbd2e', '#28c941'].entries()) {
      c.fillStyle = color
      c.beginPath()
      c.arc(barH * (0.62 + 0.5 * i), barH * 0.5, barH * 0.16, 0, Math.PI * 2)
      c.fill()
    }
  }
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  c.drawImage(image, 0, barH, winW, winH - barH)
  if (settings.border) {
    c.beginPath()
    c.roundRect(0, 0, winW, winH, radius)
    c.strokeStyle = '#ffffff66'
    c.lineWidth = settings.border * unit * 2
    c.stroke()
  }
  if (track.actions.length) pointer(c, px, py, age, settings, unit / scale, move.opacity)
  c.restore()
  caption(c, track, settings, t)
}
