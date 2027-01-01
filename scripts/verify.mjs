import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

function run(command, ...args) {
  const result = spawnSync(command, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const npm = (...args) => run(process.execPath, process.env.npm_execpath, ...args)
const out = 'takes/verified'
mkdirSync(out, { recursive: true })
npm('run', 'check')
npm('exec', '--', 'prettier', '--check', '.')
npm('run', 'build')
npm('test')
npm('run', 'e2e')
run(
  process.execPath,
  'dist/cli.js',
  'record',
  'examples/trip.spec.ts',
  '--format',
  'both',
  '-o',
  out + '/trip',
)
for (const ext of ['mp4', 'gif']) {
  run(
    process.env.FFMPEG_PATH || 'ffmpeg',
    '-v',
    'error',
    '-xerror',
    '-i',
    out + '/trip.' + ext,
    '-f',
    'null',
    '-',
  )
}
npm('pack', '--ignore-scripts', '--pack-destination', out)
