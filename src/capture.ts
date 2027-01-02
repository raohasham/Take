import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { maskPage } from './privacy.js'
import type { Page } from '@playwright/test'
import { maxBytes, parseTrace, saveProject, type ScreenFrame } from './trace.js'
import { settings, type Settings } from './model.js'

export type CaptureOptions = {
  fps?: number
  jpegQuality?: number
  settle?: number
  mask?: string[]
  maskSensitive?: boolean
}

/** Run in a fresh, fixed-size context without any existing video or trace recorder. */
export async function capture(
  page: Page,
  run: (page: Page) => Promise<void>,
  style: Partial<Settings> = {},
  {
    fps = 30,
    jpegQuality = 94,
    settle = 450,
    mask = [],
    maskSensitive = false,
  }: CaptureOptions = {},
) {
  const config = settings(style)
  const size = page.viewportSize()
  if (!size) throw new Error('Set a fixed viewport before starting Take capture.')
  if (!page.screencast?.start)
    throw new Error('Full-resolution capture requires Playwright 1.66 or later.')
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) throw new Error('Capture FPS must be 1–60')
  if (!Number.isInteger(jpegQuality) || jpegQuality < 30 || jpegQuality > 100)
    throw new Error('JPEG quality must be 30–100')
  if (!Number.isInteger(settle) || settle < 0 || settle > 10000)
    throw new Error('Settle time must be 0–10000 ms')
  const temp = await mkdtemp(join(tmpdir(), 'take-capture-'))
  const path = join(temp, 'trace.zip')
  const tracing = page.context().tracing
  const frames: ScreenFrame[] = []
  let total = 0
  let unmask: undefined | (() => Promise<void>)
  try {
    unmask = await maskPage(page, maskSensitive, mask)
    // Keep the continuous compositor stream. Trace thumbnails can be throttled
    // during animations, so the trace is used only to recover input events.
    await tracing.start({ screenshots: false, snapshots: false, sources: false })
    try {
      await page.screencast.start({
        size,
        quality: jpegQuality,
        fps,
        onFrame: ({ timestamp, data }) => {
          if (total > maxBytes) return
          const previous = frames.at(-1)
          if (previous && data.equals(previous.data)) return
          if (
            previous &&
            frames.length > 1 &&
            Math.round(((timestamp - frames[0].timestamp) * fps) / 1000) ===
              Math.round(((previous.timestamp - frames[0].timestamp) * fps) / 1000)
          ) {
            total -= frames.pop()!.data.length
          }
          total += data.length
          if (total <= maxBytes) frames.push({ timestamp, data })
        },
      })
      try {
        await run(page)
        if (settle > 0) await page.waitForTimeout(settle)
      } finally {
        if (!page.isClosed()) await page.screencast.stop()
      }
    } finally {
      await tracing.stop({ path })
    }
    if (total > maxBytes)
      throw new Error('Capture exceeded 128 MiB. Reduce the viewport, frame rate or JPEG quality.')
    if (!frames.length) throw new Error('No browser frames were captured.')
    const recording = parseTrace(await readFile(path), { ...size, frames })
    return saveProject(recording, config)
  } finally {
    await unmask?.()
    await rm(temp, { recursive: true, force: true })
  }
}
