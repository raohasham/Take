import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdir, open, readdir, readFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { cues } from './subtitles.js'
import type { Settings, Timeline } from './model.js'

export type AudioOptions = { narrate?: string; voiceover?: string }

// Piper 1.x produces one mono PCM WAV per nonempty line. Use the local
// executable once so loading the voice is independent of the shot count.
async function synthesize(model: string, lines: string[], dir: string) {
  await access(resolve(model))
  await access(resolve(model) + '.json')
  await mkdir(dir)
  const processVoice = spawn(process.env.PIPER_PATH || 'piper', ['-m', resolve(model), '-d', dir], {
    stdio: ['pipe', 'ignore', 'pipe'],
  })
  let error = ''
  processVoice.stderr.on('data', (chunk) => {
    error = (error + chunk).slice(-1500)
  })
  processVoice.stdin.on('error', () => {}) // The close status reports early termination.
  const finished = once(processVoice, 'close')
  processVoice.stdin.end(lines.join('\n') + '\n')
  const [status] = await finished.catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT')
      throw new Error('Install piper-tts or set PIPER_PATH to use --narrate.')
    throw e
  })
  if (status !== 0) throw new Error('Piper failed. ' + error.trim())
  const files = (await readdir(dir))
    .filter((f) => /^\d+\.wav$/.test(f))
    .sort((a, b) => a.length - b.length || a.localeCompare(b))
  if (files.length !== lines.length)
    throw new Error('Expected one timestamped WAV per caption. Use piper-tts 1.x.')
  return files.map((file) => join(dir, file))
}

export function monoPcm(wav: Buffer) {
  const invalid = () => new Error('Expected mono 16-bit PCM from Piper.')
  if (wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE')
    throw invalid()
  let rate = 0
  for (let pos = 12; pos + 8 <= wav.length;) {
    const name = wav.toString('ascii', pos, pos + 4)
    const length = wav.readUInt32LE(pos + 4)
    pos += 8
    if (pos + length > wav.length) throw invalid()
    if (name === 'fmt ') {
      if (
        length < 16 ||
        wav.readUInt16LE(pos) !== 1 ||
        wav.readUInt16LE(pos + 2) !== 1 ||
        wav.readUInt16LE(pos + 14) !== 16
      )
        throw invalid()
      rate = wav.readUInt32LE(pos + 4)
    }
    if (name === 'data' && rate > 0 && length > 0 && length % 2 === 0)
      return { rate, data: wav.subarray(pos, pos + length) }
    pos += length + (length % 2)
  }
  throw invalid()
}

export async function audioInput(
  track: Timeline,
  style: Settings,
  options: AudioOptions,
  tmp: string,
) {
  if (options.narrate && options.voiceover)
    throw new Error('Choose either --narrate or --voiceover.')
  if (options.voiceover) {
    const file = resolve(options.voiceover)
    await access(file)
    return ['-protocol_whitelist', 'file,pipe', '-i', file]
  }
  if (!options.narrate) return []
  const entries = cues(track, style)
  if (!entries.length) throw new Error('Narration needs at least one visible caption.')
  const files = await synthesize(
    options.narrate,
    entries.map((c) => c.text),
    join(tmp, 'speech'),
  )
  const path = join(tmp, 'voice.pcm')
  const pcm = await open(path, 'wx')
  let rate = 0
  try {
    for (const [i, entry] of entries.entries()) {
      const clip = monoPcm(await readFile(files[i]))
      if (rate && rate !== clip.rate) throw new Error('Inconsistent speech sample rate')
      rate = clip.rate
      const offset = Math.round((entry.start * rate) / 1000) * 2
      const boundary = Math.round(((entries[i + 1]?.start ?? track.duration) * rate) / 1000) * 2
      if (offset + clip.data.length > boundary)
        throw new Error(
          'Narration for shot ' +
            entry.shot +
            ' is too long. Shorten its caption or reduce --speed.',
        )
      await pcm.write(clip.data, 0, clip.data.length, offset)
    }
  } finally {
    await pcm.close()
  }
  return ['-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', path]
}
