import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseTrace } from '../src/trace.ts'
const exec = promisify(execFile)
const fixture = 'studio/public/roam.zip'
const render = (...args: string[]) =>
  exec(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'render', fixture, ...args])
async function temp(t: import('node:test').TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'take-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}
test('validates options before starting the encoder', async () => {
  await assert.rejects(render('--fps', '0'), /FPS must be/)
  await assert.rejects(render('--size', '5000'), /Size must be/)
  await assert.rejects(render('--theme', 'invalid'), /Invalid value for theme/)
})
test('CLI flags take precedence over a settings file and project exports cannot replace a trace', async (t) => {
  const dir = await temp(t)
  const out = join(dir, 'reopen me.zip')
  const config = join(dir, 'settings.json')
  await writeFile(config, JSON.stringify({ theme: 'moss', cursor: false, zoom: 1.25 }))
  await render('-o', out, '--config', config, '--theme', 'tide', '--no-chrome')
  const bytes = await readFile(out)
  const saved = parseTrace(bytes)
  assert.equal(saved.config?.theme, 'tide')
  assert.equal(saved.config?.zoom, 1.25)
  assert.equal(saved.config?.cursor, false)
  assert.equal(saved.config?.chrome, false)
  assert.equal(saved.actions.length, 4)
  await assert.rejects(render('-o', out), /EEXIST/)
  assert.ok(bytes.equals(await readFile(out)))
})
test('a missing encoder leaves the last complete export untouched and cleans up temporary files', async (t) => {
  const dir = await temp(t)
  const out = join(dir, 'clip.mp4')
  await writeFile(out, 'last good render')
  await assert.rejects(
    exec(process.execPath, ['--import', 'tsx', 'src/cli.ts', 'render', fixture, '-o', out], {
      env: { ...process.env, FFMPEG_PATH: join(dir, 'unavailable') },
    }),
    /FFmpeg was not found/,
  )
  assert.equal(await readFile(out, 'utf8'), 'last good render')
  assert.deepEqual(await readdir(dir), ['clip.mp4'])
})

test('inspects shots, applies a preset then merges repeated shot flags', async (t) => {
  const dir = await temp(t)
  const file = join(dir, 'project.zip')
  await render(
    '-o',
    file,
    '--preset',
    'linen',
    '--chrome',
    '--no-ripple',
    '--cursor-style',
    'ring',
    '--caption',
    '1=Day 1',
    '--caption',
    '2=Day 2 = Tre Cime',
    '--shot-zoom',
    '2=1.5',
    '--lead-out',
    '1.2',
  )
  const source = parseTrace(await readFile(file))
  assert.equal(source.config?.theme, 'sand')
  assert.equal(source.config?.chrome, true)
  assert.equal(source.config?.ripple, false)
  assert.equal(source.config?.cursorStyle, 'ring')
  assert.equal(source.config?.leadOut, 1.2)
  assert.deepEqual(source.config?.edits[1], { caption: 'Day 2 = Tre Cime', zoom: 1.5 })
  const { stdout } = await exec(process.execPath, [
    '--import',
    'tsx',
    'src/cli.ts',
    'inspect',
    file,
    '--json',
  ])
  const { shots, frames } = JSON.parse(stdout)
  assert.equal(shots[0].edit.caption, 'Day 1')
  assert.equal(shots.length, 4)
  assert.equal(frames, source.frames.length)
  await assert.rejects(render('--caption', '5=hello'), /shot number/)
})

test('exports a PNG at an edited timestamp and validates the time', async (t) => {
  const file = join(await temp(t), 'poster.png')
  await render('-o', file, '--at', '2.5', '--size', '480', '--aspect', '4:5')
  const png = await readFile(file)
  assert.equal(png.readUInt32BE(16), 384)
  assert.equal(png.readUInt32BE(20), 480)
  await assert.rejects(render('-o', file, '--at', '200'), /outside the clip/)
  assert.ok(png.equals(await readFile(file)))
})

test('exports text tracks directly and fails early for incompatible audio', async (t) => {
  const out = join(await temp(t), 'trip.srt')
  await render('-o', out, '--caption', '1=Pick a day')
  assert.match(await readFile(out, 'utf8'), /^1\n.* --> .*\nPick a day/)
  await assert.rejects(render('--format', 'gif', '--voiceover', 'intro.wav'), /Audio requires/)
  await assert.rejects(
    render('--narrate', 'voice.onnx', '--voiceover', 'intro.wav'),
    /Choose either/,
  )
})
