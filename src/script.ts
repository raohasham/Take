import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Page } from '@playwright/test'
import { capture, type CaptureOptions } from './capture.js'
import { parseTrace } from './trace.js'

type Script = {
  default: (page: Page) => Promise<void>
  setup?: (page: Page) => Promise<void>
  viewport?: { width: number; height: number }
  style?: unknown
}
export async function shoot(input: string, options: CaptureOptions, viewport?: string) {
  const script: Script = await import(pathToFileURL(resolve(input)).href)
  if (typeof script.default !== 'function')
    throw new Error('A capture script must export a default async function that receives a page.')
  let size = script.viewport ?? { width: 1440, height: 900 }
  if (viewport) {
    if (!/^\d+x\d+$/.test(viewport)) throw new Error('Expected --viewport WIDTHxHEIGHT')
    const [width, height] = viewport.split('x').map(Number)
    size = { width, height }
  }
  if (![size.width, size.height].every((v) => Number.isInteger(v) && v >= 240 && v <= 4096))
    throw new Error('Viewport edges must be 240–4096 pixels')
  const local = createRequire(resolve('package.json'))
  let pw: typeof import('@playwright/test')
  try {
    pw = local('@playwright/test')
  } catch {
    throw new Error('Install @playwright/test in the current project to use take capture.')
  }
  const browser = await pw.chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const page = await browser.newPage({ viewport: size })
    if (script.setup) await script.setup(page)
    const { settings } = await import('./model.js')
    return parseTrace(await capture(page, script.default, settings(script.style ?? {}), options))
  } finally {
    await browser.close()
  }
}
