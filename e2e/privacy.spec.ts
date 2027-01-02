import { test, expect } from '@playwright/test'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { capture, parseTrace } from '../dist/index.js'

test('screens sensitive fields and CSS matches before frames reach the project', async ({
  page,
}) => {
  const html =
    '<style>body{margin:0;background:white}input,div{border:none;display:block;box-sizing:border-box;width:200px;height:100px;background:red}</style><input type="email" value="private@example.test"><div class="private">Private</div><div>Public</div>'
  await page.route('https://example.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: html }),
  )
  await page.goto('https://example.test/first')
  const zip = await capture(
    page,
    async (p) => {
      await p.locator('input').fill('test@example.org')
      await p.locator('.private').evaluate((e) => {
        e.outerHTML = '<div data-private>Replaced</div>'
      })
      await p.waitForTimeout(100)
      await p.goto('https://example.test/next')
      await expect(p.locator('.private')).toHaveCSS('filter', 'brightness(0)')
    },
    {},
    { maskSensitive: true, mask: ['.private'] },
  )
  await expect(page.locator('.private')).toHaveCSS('filter', 'none')
  await expect(page.locator('input')).toHaveValue('private@example.test')
  const recording = parseTrace(zip)
  const canvas = createCanvas(recording.width, recording.height),
    ctx = canvas.getContext('2d')
  expect(recording.images.size).toBeGreaterThan(0)
  for (const bytes of recording.images.values()) {
    ctx.drawImage(await loadImage(Buffer.from(bytes)), 0, 0)
    const pixel = (y: number) => ctx.getImageData(100, y, 1, 1).data[0]
    expect(pixel(50)).toBeLessThan(15)
    expect(pixel(150)).toBeLessThan(15)
    expect(pixel(250)).toBeGreaterThan(235)
  }
})
test('an invalid selector fails before the workflow runs', async ({ page }) => {
  let started = false
  await expect(
    capture(
      page,
      async () => {
        started = true
      },
      {},
      { mask: ['#bad['] },
    ),
  ).rejects.toThrow(/Invalid mask selector/)
  expect(started).toBe(false)
})
