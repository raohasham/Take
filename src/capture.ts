import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { maxBytes, parseTrace, saveProject } from './trace.js'
import { settings, type Settings } from './model.js'

/**
 * Record a single page at viewport resolution in a fresh Playwright context.
 * The caller owns the page. Tracing and video must be off when entering.
 * Returns an editable Take ZIP, with no embedded Playwright source or network log.
 */
export async function capture(
  page: Page,
  run: (page: Page) => Promise<void>,
  style: Partial<Settings> = {},
) {
  const config = settings(style)
  const size = page.viewportSize()
  if (!size) throw new Error('Set a fixed viewport before starting Take capture.')
  if (!page.screencast?.start)
    throw new Error('Full-resolution capture requires Playwright 1.66 or later.')
  const temp = await mkdtemp(join(tmpdir(), 'take-capture-'))
  const path = join(temp, 'trace.zip')
  const tracing = page.context().tracing
  try {
    // The first consumer sets Playwright's shared screencast size. Start it
    // before tracing to avoid the default 800px thumbnail stream.
    await page.screencast.start({ size, quality: 95, onFrame: () => {} })
    try {
      await tracing.start({ screenshots: true, snapshots: false, sources: false })
      try {
        await run(page)
        // Allow the final paint and screencast acknowledgement to arrive.
        await page.waitForTimeout(250)
      } finally {
        await tracing.stop({ path })
      }
    } finally {
      if (!page.isClosed()) await page.screencast.stop()
    }
    const bytes = await readFile(path)
    if (bytes.length > maxBytes)
      throw new Error('Recording is too large. Capture a shorter sequence.')
    return saveProject(parseTrace(bytes), config)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}
