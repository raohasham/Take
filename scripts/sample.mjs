import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { capture, parseTrace, timeline } from '../dist/index.js'

const items = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  for (const id of items.length ? items : ['forma', 'metrics', 'roam']) {
    const example = await import('../examples/' + id + '.mjs')
    const page = await browser.newPage({ viewport: example.viewport })
    await example.setup(page)
    const zip = await capture(page, example.default, example.style, { fps: 30, jpegQuality: 90 })
    const source = parseTrace(zip)
    if (!source.actions.length || source.frames.length < 12)
      throw new Error('Expected a moving walkthrough')
    console.log(
      id,
      zip.length,
      source.frames.length,
      source.actions,
      timeline(source, source.config).duration,
    )
    await writeFile('studio/public/' + id + '.zip', zip)
    await page.close()
  }
} finally {
  await browser.close()
}
