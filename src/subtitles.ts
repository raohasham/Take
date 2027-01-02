import { inCut, type Settings, type Timeline } from './model.js'

export type Cue = { shot: number; start: number; end: number; text: string }
export function cueAt(track: Timeline, s: Settings, index: number): Cue | undefined {
  const text = s.edits[index]?.caption?.trim().replace(/\s+/g, ' ')
  const action = track.actions[index]
  if (!text || !action || !inCut(action.at, track.duration, s)) return
  const next = track.actions[index + 1]
  const until = next && inCut(next.at, track.duration, s) ? next.at : track.duration
  const start = Math.round(action.at)
  const end = Math.round(Math.min(until, action.at + 3000))
  if (end <= start) return
  return { shot: index + 1, start, end, text }
}

export function cues(track: Timeline, s: Settings) {
  return track.actions.map((_, i) => cueAt(track, s, i)).filter((cue): cue is Cue => !!cue)
}

function stamp(ms: number, separator: string) {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return (
    [pad(ms / 3600000), pad((ms / 60000) % 60), pad((ms / 1000) % 60)].join(':') +
    separator +
    String(ms % 1000).padStart(3, '0')
  )
}
export function subtitles(track: Timeline, s: Settings, format: 'srt' | 'vtt') {
  const entries = cues(track, s)
  if (!entries.length) throw new Error('Add a caption to at least one visible shot.')
  const sep = format === 'vtt' ? '.' : ','
  const header = format === 'vtt' ? 'WEBVTT\n\n' : ''
  return (
    header +
    entries
      .map(({ start, end, text }, i) => {
        const line = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        return [String(i + 1), stamp(start, sep) + ' --> ' + stamp(end, sep), line].join('\n')
      })
      .join('\n\n') +
    '\n'
  )
}
