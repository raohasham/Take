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
run(
  process.execPath,
  'dist/cli.js',
  'capture',
  'examples/metrics.mjs',
  '--capture-fps',
  '24',
  '--jpeg-quality',
  '88',
  '--caption',
  '1=Quarterly revenue',
  '--at',
  '2.4',
  '-o',
  out + '/chart.png',
)
run(
  process.execPath,
  'dist/cli.js',
  'render',
  'studio/public/forma.zip',
  '--size',
  '640',
  '--fps',
  '12',
  '--quality',
  'compact',
  '--end',
  '0.25',
  '-o',
  out + '/store.webm',
)
for (const file of ['trip.mp4', 'trip.gif', 'chart.png', 'store.webm']) {
  run(
    process.env.FFMPEG_PATH || 'ffmpeg',
    '-v',
    'error',
    '-xerror',
    '-i',
    out + '/' + file,
    '-f',
    'null',
    '-',
  )
}
npm('pack', '--ignore-scripts', '--pack-destination', out)
