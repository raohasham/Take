import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { settings } from '../src/model'

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('canvas')).toBeVisible()
})

test('seeks, plays, pauses, edits, restores history, round-trips CLI settings', async ({
  page,
}) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  const preview = page.locator('canvas')
  const before = await preview.screenshot()
  await btn('Next action').click()
  await expect.poll(async () => !(await preview.screenshot()).equals(before)).toBe(true)
  await btn('Play').click()
  await page.waitForTimeout(300)
  await btn('Pause').click()
  await btn('moss background').click()
  await btn('Undo').click()
  await expect(btn('sand background')).toHaveAttribute('aria-pressed', 'true')
  await btn('Redo').click()
  await page.getByLabel('Aspect ratio').selectOption('1:1')
  await expect(preview).toHaveAttribute('height', '1280')
  await btn('Motion').click()
  await page.getByRole('switch', { name: 'Auto zoom' }).click()
  await expect(page.locator('.zooms button')).toHaveText(Array(5).fill('1×'))
  await btn('Timing').click()
  await page.getByRole('slider', { name: /Start/ }).press('ArrowRight')
  const pending = page.waitForEvent('download')
  await btn('Save JSON').click()
  const config = settings(JSON.parse(await readFile(await (await pending).path(), 'utf8')))
  expect(config).toMatchObject({ theme: 'moss', zoom: 1, aspect: '1:1', start: 0.001 })
  await btn('Forma headphones').click()
  await btn('Reset edits').click()
  await page.locator('input[accept=".json"]').setInputFiles(await (await pending).path())
  await expect(preview).toHaveAttribute('height', '1280')
})

test('opens a local trace, rejects invalid input and never posts the file', async ({ page }) => {
  const sent: string[] = []
  page.on('request', (req) => {
    if (req.method() !== 'GET' || !req.url().startsWith('http://127.0.0.1:4186/'))
      sent.push(req.url())
  })
  await page.getByRole('button', { name: 'Import trace' }).click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByText('Choose a trace', { exact: false }).click()
  await (await chooser).setFiles(resolve('studio/public/roam.zip'))
  await expect(page.getByRole('button', { name: 'roam', exact: true })).toBeVisible()
  await page
    .locator('input[accept=".zip"]')
    .setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('x') })
  await expect(page.getByRole('alert')).toContainText('Cannot open')
  await expect(page.locator('canvas')).toBeVisible()
  expect(sent.filter((url) => !url.startsWith('blob:'))).toEqual([])
})
for (const format of ['GIF', 'MP4', 'WebM', 'PNG'] as const) {
  test('exports a decodable ' + format, async ({ page }, info) => {
    await page.getByRole('button', { name: 'Export video' }).click()
    await page.getByRole('button', { name: format, exact: true }).click()
    if (
      format === 'MP4' &&
      !(await page.evaluate(
        async () =>
          typeof VideoEncoder !== 'undefined' &&
          (
            await VideoEncoder.isConfigSupported({
              codec: 'avc1.42001f',
              width: 1280,
              height: 720,
              bitrate: 5000000,
              framerate: 30,
            })
          ).supported,
      ))
    ) {
      await page.getByRole('button', { name: 'Export MP4' }).click()
      await expect(page.getByRole('alert')).toContainText('H.264')
      return
    }
    const download = page.waitForEvent('download', { timeout: 80000 })
    await page.getByRole('button', { name: 'Export ' + format }).click()
    const file = info.outputPath('studio.' + format.toLowerCase())
    await (await download).saveAs(file)
    const probe = JSON.parse(
      execFileSync(
        'ffprobe',
        ['-loglevel', 'error', '-show_streams', '-show_format', '-of', 'json', file],
        {
          encoding: 'utf8',
        },
      ),
    )
    const stream = probe.streams[0]
    expect(stream.codec_name).toBe({ GIF: 'gif', MP4: 'h264', WebM: 'vp9', PNG: 'png' }[format])
    expect(stream.width).toBe(format === 'GIF' ? 640 : 1280)
    if (format !== 'PNG') expect(+probe.format.duration).toBeGreaterThan(7)
    execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-'])
  })
}
test('fits a narrow phone and desktop without horizontal scrolling', async ({ page }) => {
  for (const [width, height] of [
    [320, 700],
    [390, 844],
    [820, 1050],
    [1024, 720],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const rect = await page.locator('canvas').boundingBox()
    expect(rect!.x).toBeGreaterThanOrEqual(0)
    expect(rect!.width + rect!.x).toBeLessThanOrEqual(width)
  }
})

test('captures at viewport resolution and drops private trace payloads', async ({ browser }) => {
  const { capture, parseTrace } = await import('../dist/index.js')
  const { loadImage } = await import('@napi-rs/canvas')
  const page = await browser.newPage({ viewport: { width: 1400, height: 850 } })
  try {
    const bytes = await capture(
      page,
      async (p) => {
        await p.setContent('<button data-testid="PRIVATE_MARKER">Show details</button>')
        await p.getByTestId('PRIVATE_MARKER').click()
      },
      { theme: 'tide' },
    )
    const r = parseTrace(bytes)
    expect(Buffer.from(bytes).includes('PRIVATE_MARKER')).toBe(false)
    expect(r.actions).toHaveLength(1)
    expect(r.config?.theme).toBe('tide')
    const image = await loadImage(Buffer.from(r.images.get(r.frames.at(-1)!.key)!))
    expect(image.width).toBe(1400)
  } finally {
    await page.close()
  }
})

test('a saved project restores media and styling after reload', async ({ page }) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  await btn('bloom background').click()
  await btn('Forma headphones').click()
  const pending = page.waitForEvent('download')
  await btn('Save project').click()
  const zip = await pending
  expect(zip.suggestedFilename()).toBe('Forma headphones.take.zip')
  await page.reload()
  await expect(btn('sand background')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('input[accept=".zip"]').setInputFiles(await zip.path())
  await expect(btn('bloom background')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.zooms button')).toHaveCount(5)
})

test('opens every example and applies a preset without losing shot edits', async ({ page }) => {
  const btn = (name: string) => page.getByRole('button', { name, exact: true })
  for (const [name, count] of [
    ['Dolomites trip', 4],
    ['Orbit analytics', 5],
    ['Forma headphones', 5],
  ] as const) {
    await btn('Examples').click()
    await page.locator('.example').filter({ hasText: name }).click()
    await expect(btn(name)).toBeVisible()
    await expect(page.locator('.zooms button')).toHaveCount(count)
  }
  await btn('Edit shot 2').click()
  await page.getByLabel('Shot caption').fill('Choose titanium')
  await page.getByLabel('Mode', { exact: true }).selectOption('smart')
  await page.getByLabel('Shape').selectOption('ring')
  await page.getByRole('slider', { name: /Shot zoom/ }).press('ArrowRight')
  await btn('Style').click()
  await page.getByLabel('Preset', { exact: true }).selectOption('focus')
  await expect(btn('iris background')).toHaveAttribute('aria-pressed', 'true')
  await expect(btn('Edit shot 2')).toContainText('Choose titanium')
  const pending = page.waitForEvent('download')
  await btn('Forma headphones').click()
  await btn('Save project').click()
  const file = await (await pending).path()
  await page.reload()
  await expect(btn('Forma headphones')).toBeVisible()
  await page.locator('input[accept=".zip"]').setInputFiles(file)
  await expect(btn('Edit shot 2')).toHaveText('Choose titanium')
  await btn('Edit shot 2').click()
  await expect(page.getByLabel('Shot caption')).toHaveValue('Choose titanium')
  await expect(page.getByRole('slider', { name: /Shot zoom/ })).toHaveValue('1.13')
  await btn('Reset shot').click()
  await expect(page.getByLabel('Shot caption')).toHaveValue('')
})

test('exports the edited shot as a standalone subtitle track', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit shot 2' }).click()
  await page.getByLabel('Shot caption').fill('Change finish')
  await page.getByRole('button', { name: 'Export video' }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download VTT' }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('Forma headphones.vtt')
  expect(await readFile(await file.path(), 'utf8')).toMatch(
    /^WEBVTT\n\n1\n.* --> .*\nChange finish/,
  )
})
