import { type Recording, indexAt, dimensions, type Settings, type Timeline } from '../src/model'
import { paint, backdrop } from '../src/paint'

export class Frames {
  private urls = new Map<string, string>()
  private loaded = new Map<string, Promise<HTMLImageElement>>()
  constructor(readonly source: Recording & { config?: Settings }) {}
  url(key: string) {
    if (!this.urls.has(key)) {
      const bytes = this.source.images.get(key)!
      this.urls.set(
        key,
        URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })),
      )
    }
    return this.urls.get(key)!
  }
  get(key: string) {
    if (!this.loaded.has(key)) {
      if (this.loaded.size >= 10) this.loaded.delete(this.loaded.keys().next().value!)
      const img = new Image()
      img.src = this.url(key)
      this.loaded.set(
        key,
        img.decode().then(() => img),
      )
    }
    return this.loaded.get(key)!
  }
  dispose() {
    for (const url of this.urls.values()) URL.revokeObjectURL(url)
  }
}

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return el
}

export function renderer(
  screen: HTMLCanvasElement,
  frames: Frames,
  track: Timeline,
  config: Settings,
) {
  const bg = canvas(screen.width, screen.height)
  backdrop(bg.getContext('2d')!, config.theme)
  let ticket = 0
  return async (time: number) => {
    const id = ++ticket
    const key = track.frames[Math.max(0, indexAt(track.frames, time))].key
    const img = await frames.get(key)
    if (id === ticket) paint(screen.getContext('2d')!, frames.source, track, config, time, img, bg)
  }
}

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export async function snapshot(
  frames: Frames,
  track: Timeline,
  config: Settings,
  size: number,
  time: number,
) {
  const { width, height } = dimensions(frames.source, config, size)
  const screen = canvas(width, height)
  await renderer(screen, frames, track, config)(time)
  return new Promise<Blob>((resolve, reject) =>
    screen.toBlob(
      (file) => (file ? resolve(file) : reject(new Error('Could not create PNG.'))),
      'image/png',
    ),
  )
}

export async function encode(
  frames: Frames,
  track: Timeline,
  config: Settings,
  format: 'mp4' | 'webm' | 'gif',
  size: number,
  fps: number,
  progress: (n: number) => void,
  signal: AbortSignal,
) {
  const count = Math.ceil((track.duration * fps) / 1000)
  if (count > 18000 || (format === 'gif' && count > 600))
    throw new Error('Shorten this clip or use the CLI to export a longer recording.')
  const { width, height } = dimensions(frames.source, config, size)
  const screen = canvas(width, height)
  const ctx = screen.getContext('2d', { willReadFrequently: format === 'gif' })!
  const draw = renderer(screen, frames, track, config)
  async function loop(write: (i: number) => Promise<void>) {
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted()
      await draw((i * 1000) / fps)
      await write(i)
      progress((i + 1) / count)
      if (i % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 0))
    }
    signal.throwIfAborted()
  }
  if (format === 'gif') {
    const { GIFEncoder, quantize, applyPalette } = await import('gifenc')
    const gif = GIFEncoder()
    await loop(async (i) => {
      const { data } = ctx.getImageData(0, 0, width, height)
      const palette = quantize(data, 256)
      const delay = 10 * (Math.round(((i + 1) * 100) / fps) - Math.round((i * 100) / fps))
      gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay })
    })
    gif.finish()
    return new Blob([gif.bytes()], { type: 'image/gif' })
  }
  const { Output, Mp4OutputFormat, WebMOutputFormat, BufferTarget, CanvasSource, canEncodeVideo } =
    await import('mediabunny')
  const webm = format === 'webm'
  const codec = webm ? 'vp9' : 'avc'
  const bitrate = Math.round(
    Math.max(
      800000,
      (width * height * { compact: 3, balanced: 6, high: 10 }[config.quality] * fps) / 30,
    ),
  )
  if (!(await canEncodeVideo(codec, { width, height, bitrate })))
    throw new Error(
      (webm ? 'VP9' : 'H.264') +
        ' encoding is unavailable. Try Chrome or Edge on localhost or HTTPS, export a GIF, or use the CLI.',
    )
  const output = new Output({
    format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(),
    target: new BufferTarget(),
  })
  const video = new CanvasSource(screen, {
    codec,
    bitrate,
  })
  output.addVideoTrack(video, { frameRate: fps })
  await output.start()
  try {
    await loop((i) => video.add(i / fps, 1 / fps))
    await output.finalize()
    return new Blob([output.target.buffer!], { type: 'video/' + format })
  } catch (error) {
    await output.cancel()
    throw error
  }
}
