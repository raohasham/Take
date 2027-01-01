import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { parseTrace } from '../src/trace.ts'
import { settings, timeline, dimensions, indexAt } from '../src/model.ts'

function sample(legacy = false) {
  const cast = (at: number) => ({
    type: 'screencast-frame',
    width: 800,
    height: 600,
    timestamp: at,
    pageId: 'page',
    ...(legacy ? { sha1: at + '.jpeg' } : { file: 'screencast/' + at + '.jpeg' }),
  })
  const lines = [
    cast(10),
    {
      type: 'before',
      method: 'click',
      callId: 'id',
      startTime: 150,
      params: { selector: 'PRIVATE' },
    },
    { type: 'input', callId: 'id', point: { x: 200, y: 300 } },
    cast(180),
    cast(5010),
  ]
  return parseTrace(
    zipSync({
      '0-trace.trace': strToU8(lines.map((e) => JSON.stringify(e)).join('\n')),
      'resources/private': strToU8('PRIVATE'),
      ...Object.fromEntries(
        [10, 180, 5010].map((t) => [
          (legacy ? 'resources/' : 'screencast/') + t + '.jpeg',
          new Uint8Array([255, 216, 255]),
        ]),
      ),
    }),
  )
}
test('reads current and legacy frame layouts and discards private payloads', () => {
  for (const legacy of [true, false]) {
    const r = sample(legacy)
    assert.equal(r.images.size, 3)
    assert.equal(JSON.stringify(r).includes('PRIVATE'), false)
    assert.deepEqual(r.actions, [{ at: 140, x: 0.25, y: 0.5, kind: 'click' }])
  }
})
test('paces fast actions, compresses idle time and maps post-click frames', () => {
  const r = timeline(sample(), settings({ maxPause: 2 }))
  assert.equal(r.duration, 3200)
  assert.equal(r.actions[0].at, 1200)
  assert.equal(r.frames[1].at, 1230)
  assert.equal(indexAt(r.frames, 1229), 0)
  assert.equal(indexAt(r.frames, 1230), 1)
  const edited = timeline(sample(), settings({ maxPause: 2, start: 0.25, end: 0.75, speed: 2 }))
  assert.equal(edited.duration, 800)
  assert.equal(edited.actions[0].at, 200)
})
test('validates settings and produces encoder-compatible dimensions', () => {
  assert.deepEqual(dimensions(sample(), settings({ aspect: '9:16' }), 1280), {
    width: 720,
    height: 1280,
  })
  for (const invalid of [
    { theme: 'oops' },
    { speed: 0 },
    { start: 0.9, end: 0.3 },
    { unknown: 1 },
    { zoom: Infinity },
    { cursor: 'yes' },
  ])
    assert.throws(() => settings(invalid))
})
test('rejects corrupt and screenshot-free archives', () => {
  assert.throws(() => parseTrace(new Uint8Array([4])), /ZIP/)
  assert.throws(() => parseTrace(zipSync({})), /No screenshots/)
})

test('portable projects round-trip original frames and edits, excluding unrelated resources', async () => {
  const { saveProject } = await import('../src/trace.ts')
  const before = sample()
  const config = settings({ theme: 'tide', speed: 1.75, start: 0.1, chrome: false })
  const bytes = saveProject(before, config)
  const reopened = parseTrace(bytes)
  assert.deepEqual(reopened.config, config)
  assert.deepEqual(reopened.actions, before.actions)
  assert.deepEqual(
    reopened.frames.map((f) => f.at),
    before.frames.map((f) => f.at),
  )
  assert.equal(Buffer.from(bytes).includes('PRIVATE'), false)
})

test('camera tracks move toward their target smoothly and ease back out', async () => {
  const { camera } = await import('../src/paint.ts')
  const config = settings({ zoom: 1.5 })
  const track = timeline(sample(), config)
  const t = track.actions[0].at
  assert.equal(camera(track, 0, config).scale, 1)
  assert.ok(camera(track, t - 300, config).scale > 1)
  assert.equal(camera(track, t, config).scale, 1.5)
  assert.equal(camera(track, t, config).x, 0.25)
  assert.equal(camera(track, t, config).y, 0.5)
  assert.equal(camera(track, t + 1000 * (config.hold + config.zoomOut), config).scale, 1)
  assert.equal(camera(track, t, settings({ zoom: 1 })).scale, 1)
})

test('smart zoom holds through neighboring clicks and respects individual shot edits', async () => {
  const { camera } = await import('../src/paint.ts')
  const r = sample()
  r.actions.push({ at: 2040, x: 0.72, y: 0.42, kind: 'click' })
  const config = settings({ zoom: 1.3, edits: { 1: { zoom: 1.6, x: 0.62, caption: 'Save' } } })
  const track = timeline(r, config)
  const [a, b] = track.actions
  assert.ok(Math.abs(camera(track, (a.at + b.at) / 2, config).scale - 1.45) < 1e-10)
  assert.equal(camera(track, b.at, config).focusX, 0.62)
  assert.equal(camera(track, b.at, config).x, 0.72)
  assert.equal(camera(track, b.at, config).scale, 1.6)
  for (const options of [
    { edits: { 1: { zoom: 0 } } },
    { edits: { 1: { x: 2 } } },
    { camera: 'invalid' },
    { rippleColor: 'invalid' },
    { easing: 'invalid' },
  ])
    assert.throws(() => settings(options))
})
test('original pacing preserves source time and adds only the chosen holds', () => {
  const r = sample()
  const edit = timeline(r, settings({ pacing: 'original', leadIn: 0.4, leadOut: 0.6 }))
  assert.equal(edit.duration, r.duration + 1000)
  assert.equal(edit.actions[0].at, 540)
  assert.equal(edit.frames[1].at, 570)
})

test('trimmed clicks never animate during a freeze and remaining shots keep their numbers', async () => {
  const { camera } = await import('../src/paint.ts')
  const source = sample()
  source.actions.push({ at: 2050, x: 0.7, y: 0.4, kind: 'click' })
  const config = settings({ start: 0.25, leadIn: 2, edits: { 1: { zoom: 1.55 } }, hideIdle: 0 })
  const track = timeline(source, config)
  assert.ok(track.actions[0].at < 2000)
  assert.equal(camera(track, 500, config).age, Infinity)
  assert.equal(camera(track, track.actions[1].at, config).scale, 1.55)
  const trimmed = settings({ end: 0.15, leadOut: 2, hideIdle: 0 })
  const still = timeline(source, trimmed)
  const end = camera(still, still.duration, trimmed)
  assert.equal(end.opacity, 0)
  assert.equal(end.scale, 1)
})
