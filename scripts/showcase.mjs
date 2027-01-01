// Produce a short reel from real Take exports, with two typeset title cards.
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'
import { parseTrace, render } from '../dist/index.js'
import { shoot } from '../dist/script.js'

const ffmpeg = (...args) =>
  execFileSync(process.env.FFMPEG_PATH || 'ffmpeg', ['-v', 'error', '-y', ...args], {
    stdio: 'inherit',
  })
const dir = 'takes'
const path = (name) => join(dir, name + '.mp4')
const assets = [
  ['forma', 'Forma'],
  ['metrics', 'Orbit'],
  ['roam', 'Roam'],
]
await mkdir(dir, { recursive: true })
const temp = await mkdtemp(join(dir, '.showcase-'))
const encode = ['-c:v', 'libx264', '-crf', '16', '-preset', 'veryfast', '-pix_fmt', 'yuv420p']
async function exportClip(source, name) {
  console.log('Rendering ' + name)
  await render(source, source.config, path(name), 1920, 30)
}

async function titles() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    const font = async (file) => (await readFile('node_modules/' + file)).toString('base64')
    const sans = await font('@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')
    const mono = await font('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2')
    const logo = await readFile('studio/public/take.svg', 'utf8')
    await page.setContent(`<style>
 @font-face{font-family:Inter;src:url(data:font/woff2;base64,${sans});font-weight:100 900}
 @font-face{font-family:Plex;src:url(data:font/woff2;base64,${mono})}
 body{margin:0;background:#101012;color:#f9f9f9;font:500 49px/1.1 Inter;letter-spacing:-2.2px;text-align:center;height:100vh;display:grid;place-content:center}
 main{display:grid;justify-items:center;gap:52px;margin-bottom:48px}
 header{font:730 220px/1 Inter;letter-spacing:-15px;display:flex;align-items:center;margin-left:-14px}
 svg{width:232px}
 small{font:400 40px Plex;letter-spacing:-1px;color:#c1f975}
 .out header{font:400 106px Plex;letter-spacing:-5px;gap:30px}
 .out span{min-width:880px;text-align:left}.out svg{width:115px}
 footer{position:absolute;bottom:0;width:100%;display:flex;align-items:flex-end;justify-content:space-around}
 i{background:#424247;display:block;width:3px;height:24px}
 </style><main><header>${logo}<span>Take</span></header><div>Product videos from Playwright.</div></main>
 <footer>${'<i></i>'.repeat(91)}</footer>`)
    await page.evaluate(async () => {
      await document.fonts.load('40px Plex')
      await document.fonts.ready
    })
    for (const part of ['intro', 'outro']) {
      const last = part === 'outro',
        count = last ? 81 : 66
      if (last)
        await page.evaluate(() => {
          document.body.className = 'out'
          document.querySelector('main div').innerHTML = '<small>github.com/raohasham/Take</small>'
        })
      for (let frame = 0; frame < count; frame++) {
        await page.evaluate(
          ({ frame, count, last }) => {
            const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 4
            const t = frame / count,
              p = ease(frame / 19),
              q = ease((frame - 5) / 19)
            const header = document.querySelector('header'),
              line = document.querySelector('main div')
            header.style.transform = 'translateY(' + (1 - p) * 24 + 'px)'
            header.style.opacity = String(0.6 + 0.4 * p)
            line.style.transform = 'translateY(' + (1 - q) * 28 + 'px)'
            line.style.opacity = String(q)
            if (last)
              document.querySelector('header span').textContent = 'npx take studio'.slice(
                0,
                Math.min(15, Math.floor(frame * 0.65) + 1),
              )
            document.querySelectorAll('i').forEach((el, i) => {
              const d = i - t * 108 + 9
              el.style.height = (i % 5 === 0 ? 54 : 23) + 97 * Math.exp((-d * d) / 12) + 'px'
              el.style.background = d < 0 ? '#c1f975' : '#3f3f45'
            })
          },
          { frame, count, last },
        )
        await page.screenshot({ path: join(temp, part + String(frame).padStart(3, '0') + '.png') })
      }
      ffmpeg(
        '-framerate',
        '30',
        '-i',
        join(temp, part + '%03d.png'),
        ...encode,
        join(temp, part + '.mp4'),
      )
    }
  } finally {
    await browser.close()
  }
}

try {
  if (!process.argv.includes('--reuse')) {
    for (const [id, name] of assets)
      await exportClip(parseTrace(await readFile('studio/public/' + id + '.zip')), name)
    await exportClip(await shoot('examples/studio.mjs', { jpegQuality: 96, settle: 0 }), 'Studio')
  }
  console.log('Composing Take.mp4')
  await titles()
  const studioDuration = Number(
    execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      path('Studio'),
    ]),
  )
  const cuts = [
    [join(temp, 'intro.mp4'), 0, 2.2],
    [path('Studio'), 0, studioDuration - 0.8],
    [path('Orbit'), 1.1, 5.85],
    [path('Forma'), 0.7, 8.1],
    [path('Roam'), 0.55, 6.85],
    [join(temp, 'outro.mp4'), 0, 2.7],
  ]
  const filter =
    cuts
      .map(([, start, duration], i) => {
        const trim = 'trim=start=' + start + ':duration=' + duration
        return '[' + i + ':v]' + trim + ',setpts=PTS-STARTPTS[v' + i + ']'
      })
      .join(';') +
    ';' +
    cuts.map((_, i) => '[v' + i + ']').join('') +
    'concat=n=' +
    cuts.length +
    ':v=1:a=0[v]'
  ffmpeg(
    ...cuts.flatMap(([file]) => ['-i', file]),
    '-filter_complex',
    filter,
    '-map',
    '[v]',
    ...encode,
    '-movflags',
    '+faststart',
    path('Take'),
  )
} finally {
  await rm(temp, { recursive: true, force: true })
}
