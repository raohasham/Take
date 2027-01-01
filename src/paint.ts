import { clamp, indexAt, themes, type Recording, type Settings, type Timeline } from './model.js'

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

// The camera moves the whole window so the pointer stays attached to its target.
export function camera(track: Timeline, t: number, settings: Settings) {
  const i = indexAt(track.actions, t)
  const prev = track.actions[i]
  const next = track.actions[i + 1]
  const home = { x: 0.55, y: 0.62, at: -500, kind: 'hover' }
  const a = prev ?? home
  const b = next ?? a
  const travel = Math.min(700, Math.max(1, b.at - a.at))
  const p = next ? ease((t - next.at + travel) / travel) : 0
  const x = a.x + (b.x - a.x) * p
  const y = a.y + (b.y - a.y) * p
  const exit = prev ? 1 - ease((t - prev.at - 440) / 600) : 0
  const enter = next ? ease((t - next.at + 680) / 610) : 0
  const scale = 1 + (settings.zoom - 1) * Math.max(enter, exit)
  const age = prev?.kind === 'click' ? t - prev.at : Infinity
  return { x, y, scale, age }
}

function pointer(c: Context, x: number, y: number, age: number, settings: Settings, unit: number) {
  c.save()
  c.translate(x, y)
  c.scale(unit * settings.cursorSize, unit * settings.cursorSize)
  if (settings.ripple && age < 500) {
    const t = age / 500
    c.beginPath()
    c.arc(0, 0, 7 + 31 * ease(t), 0, Math.PI * 2)
    c.strokeStyle = 'rgba(255,255,255,' + (1 - t) + ')'
    c.fillStyle = 'rgba(255,255,255,' + 0.32 * (1 - t) + ')'
    c.lineWidth = 3
    c.fill()
    c.stroke()
  }
  if (settings.cursor) {
    const depression = age < 260 ? 1 - 0.24 * Math.sin((Math.PI * age) / 260) : 1
    c.scale(depression, depression)
    c.beginPath()
    c.moveTo(0, 0)
    for (const [x, y] of [
      [3, 27],
      [9, 20],
      [15, 31],
      [20, 28],
      [14, 18],
      [24, 17],
    ])
      c.lineTo(x, y)
    c.closePath()
    c.lineJoin = 'round'
    c.lineWidth = 3.5
    c.strokeStyle = '#101016'
    c.fillStyle = 'white'
    c.shadowBlur = 4
    c.shadowColor = '#0006'
    c.shadowOffsetY = 2
    c.stroke()
    c.shadowColor = 'transparent'
    c.fill()
  }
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
  const { x, y, scale, age } = camera(track, t, settings)
  const radius = Math.min(settings.radius * unit, winW / 2, winH / 2)
  const px = x * winW,
    py = barH + y * (winH - barH)
  c.save()
  c.translate(w / 2 - (px - winW / 2) * (scale - 1), h / 2 - (py - winH / 2) * (scale - 1))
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
    c.fillStyle = '#f5f5f7'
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
  if (track.actions.length) pointer(c, px, py, age, settings, unit)
  c.restore()
}
