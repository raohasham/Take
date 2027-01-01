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
