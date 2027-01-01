import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { capture, parseTrace } from '../dist/index.js'
import { trip } from '../examples/trip.mjs'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 680 } })
  const zip = await capture(page, trip)
  const source = parseTrace(zip)
  if (source.actions.length !== 4) throw new Error('Expected four itinerary actions')
  await writeFile('studio/public/roam.zip', zip)
} finally {
  await browser.close()
}
