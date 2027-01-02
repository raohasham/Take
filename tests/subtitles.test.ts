import { test } from 'node:test'
import assert from 'node:assert/strict'
import { settings, timeline, type Recording } from '../src/model.ts'
import { cues, subtitles } from '../src/subtitles.ts'
import { monoPcm } from '../src/narration.ts'

const clip: Recording = {
  duration: 10000,
  width: 640,
  height: 360,
  images: new Map(),
  frames: [{ at: 0, key: 'x' }],
  actions: [1000, 4000, 5000].map((at) => ({ at, x: 0.25, y: 0.5, kind: 'click' })),
}
const style = settings({
  pacing: 'original',
  start: 0.2,
  leadIn: 1,
  speed: 2,
  edits: {
    0: { caption: 'trimmed' },
    1: { caption: ' First\n\n & <next> ' },
    2: { caption: 'Final' },
  },
})
test('captions honor trim, lead-in, speed, shot boundaries and escaping', () => {
  const track = timeline(clip, style)
  assert.deepEqual(cues(track, style), [
    { shot: 2, start: 2000, end: 2500, text: 'First & <next>' },
    { shot: 3, start: 2500, end: 5000, text: 'Final' },
  ])
  assert.match(
    subtitles(track, style, 'vtt'),
    /^WEBVTT\n\n1\n00:00:02.000 --> 00:00:02.500\nFirst &amp; &lt;next&gt;/,
  )
  assert.match(subtitles(track, style, 'srt'), /2\n00:00:02,500 --> 00:00:05,000\nFinal/)
  assert.throws(() => subtitles(track, settings({}), 'srt'), /caption/)
})
test('Piper audio parser accepts mono PCM and rejects malformed output', () => {
  const wave = Buffer.alloc(48)
  wave.write('RIFF')
  wave.write('WAVEfmt ', 8)
  wave.writeUInt32LE(16, 16)
  wave.writeUInt16LE(1, 20)
  wave.writeUInt16LE(1, 22)
  wave.writeUInt32LE(22050, 24)
  wave.writeUInt16LE(16, 34)
  wave.write('data', 36)
  wave.writeUInt32LE(4, 40)
  assert.equal(monoPcm(wave).rate, 22050)
  assert.equal(monoPcm(wave).data.length, 4)
  assert.throws(() => monoPcm(wave.subarray(0, 47)), /PCM/)
  wave.writeUInt16LE(2, 22)
  assert.throws(() => monoPcm(wave), /PCM/)
})
