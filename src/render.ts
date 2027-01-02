import { audioInput, type AudioOptions } from './narration.js'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { dimensions, indexAt, timeline, type Settings, type Recording } from './model.js'
import { backdrop, paint } from './paint.js'

function context(canvas: ReturnType<typeof makeCanvas>) {
  return canvas.getContext('2d') as unknown as CanvasRenderingContext2D
}
const makeCanvas = (w: number, h: number) => createCanvas(w, h)

async function encode(args: string[], pixels?: AsyncIterable<Buffer>) {
  const ffmpeg = spawn(
    process.env.FFMPEG_PATH || 'ffmpeg',
    ['-loglevel', 'error', '-nostdin', '-y', ...args],
    {
      stdio: ['pipe', 'ignore', 'pipe'],
    },
  )
  let stderr = ''
  ffmpeg.stderr.on('data', (data) => {
    stderr = (stderr + data).slice(-4096)
  })
  const exited = once(ffmpeg, 'close')
  if (!pixels) ffmpeg.stdin.end()
  const [status, feed] = await Promise.allSettled([
    exited,
    pixels ? pipeline(pixels, ffmpeg.stdin) : Promise.resolve(),
  ])
  if (status.status === 'rejected') {
    if (status.reason.code === 'ENOENT')
      throw new Error('FFmpeg was not found. Install it or set FFMPEG_PATH.')
    throw status.reason
  }
  if (feed.status === 'rejected' && feed.reason.code !== 'EPIPE') throw feed.reason
  if (status.value[0] !== 0)
    throw new Error('FFmpeg failed: ' + (stderr.trim() || status.value.join(' ')))
  if (feed.status === 'rejected') throw feed.reason
}

export async function render(
  source: Recording,
  settings: Settings,
  output: string,
  size = output.endsWith('.gif') ? 800 : 1280,
  fps = output.endsWith('.gif') ? 12 : 30,
  progress?: (value: number) => void,
  audio: AudioOptions = {},
) {
  if (!/\.(gif|mp4|webm)$/.test(output)) throw new Error('Output must end with .mp4, .webm or .gif')
  if (!Number.isInteger(size) || size < 320 || size > 3840)
    throw new Error('Size must be an integer between 320 and 3840')
  if (!Number.isInteger(fps) || fps < 1 || fps > 60)
    throw new Error('FPS must be an integer between 1 and 60')
  const track = timeline(source, settings)
  const { width, height } = dimensions(source, settings, size)
  const count = Math.ceil((track.duration * fps) / 1000)
  const canvas = makeCanvas(width, height)
  const background = makeCanvas(width, height)
  backdrop(context(background), settings.theme)
  const ctx = context(canvas)
  async function* pixels() {
    let previous: string | undefined
    let img: CanvasImageSource
    for (let i = 0; i < count; i++) {
      const t = (i * 1000) / fps
      const key = track.frames[Math.max(0, indexAt(track.frames, t))].key
      if (key !== previous) {
        img = (await loadImage(
          Buffer.from(source.images.get(key)!),
        )) as unknown as CanvasImageSource
        previous = key
      }
      paint(ctx, source, track, settings, t, img!, background as unknown as CanvasImageSource)
      // Skia reuses this memory when drawing the next frame.
      yield Buffer.from(canvas.data())
      progress?.((i + 1) / count)
    }
  }
  await mkdir(dirname(output), { recursive: true })
  const tmp = await mkdtemp(join(dirname(output), '.take-'))
  const webm = output.endsWith('.webm')
  const video = join(tmp, webm ? 'encoded.webm' : 'encoded.mp4')
  const level = ['compact', 'balanced', 'high'].indexOf(settings.quality)
  const codec = webm
    ? [
        '-c:v',
        'libvpx-vp9',
        '-row-mt',
        '1',
        '-threads',
        '4',
        '-deadline',
        'good',
        '-cpu-used',
        '4',
        '-crf',
        String([36, 29, 22][level]),
        '-b:v',
        '0',
      ]
    : [
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        String([24, 17, 14][level]),
        '-movflags',
        '+faststart',
      ]
  try {
    if (output.endsWith('.gif') && (audio.narrate || audio.voiceover))
      throw new Error('Audio requires MP4 or WebM output')
    const input = await audioInput(track, settings, audio, tmp)
    const soundtrack = input.length
      ? [
          ...input,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-af',
          'apad,atrim=duration=' + count / fps,
          '-c:a',
          webm ? 'libopus' : 'aac',
          '-b:a',
          '128k',
        ]
      : ['-an']
    await encode(
      [
        '-f',
        'rawvideo',
        '-pixel_format',
        'rgba',
        '-video_size',
        width + 'x' + height,
        '-framerate',
        String(fps),
        '-i',
        'pipe:0',
        ...soundtrack,
        ...codec,
        '-pix_fmt',
        'yuv420p',
        video,
      ],
      pixels(),
    )
    if (output.endsWith('.gif')) {
      // Two bounded-memory passes instead of buffering every uncompressed frame.
      const palette = join(tmp, 'colors.png')
      const gif = join(tmp, 'encoded.gif')
      await encode([
        '-i',
        video,
        '-vf',
        'palettegen=reserve_transparent=0',
        '-frames:v',
        '1',
        palette,
      ])
      await encode([
        '-i',
        video,
        '-i',
        palette,
        '-lavfi',
        'paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle',
        '-loop',
        '0',
        gif,
      ])
      await rename(gif, output)
    } else await rename(video, output)
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
  return { count, width, height, duration: track.duration }
}

export async function poster(
  source: Recording,
  config: Settings,
  file: string,
  size: number,
  seconds: number,
) {
  if (!file.endsWith('.png')) throw new Error('Poster path must end with .png')
  if (!Number.isInteger(size) || size < 320 || size > 3840) throw new Error('Invalid poster size')
  const track = timeline(source, config),
    t = seconds * 1000
  if (!Number.isFinite(t) || t < 0 || t > track.duration)
    throw new Error('Poster time lies outside the clip')
  const { width, height } = dimensions(source, config, size)
  const canvas = makeCanvas(width, height)
  const key = track.frames[Math.max(0, indexAt(track.frames, t))].key
  const image = await loadImage(Buffer.from(source.images.get(key)!))
  paint(context(canvas), source, track, config, t, image as unknown as CanvasImageSource)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, await canvas.encode('png'))
}
