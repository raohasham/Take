import { fileURLToPath } from 'node:url'

// A self-contained set of offline pages. Only serve the named local assets.
export async function openExample(page, html, assets = []) {
  const origin = 'https://example.test/'
  for (const file of [html, ...assets]) {
    await page.route(origin + file, (route) =>
      route.fulfill({ path: fileURLToPath(new URL(file, import.meta.url)) }),
    )
  }
  await page.goto(origin + html)
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((image) => image.decode()))
  })
}
