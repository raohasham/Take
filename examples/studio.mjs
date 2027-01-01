// Record Take itself. Serve only the bundled Studio files, offline.
import { readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const viewport = { width: 1440, height: 810 }
export const style = {
  theme: '#111113',
  padding: 0,
  aspect: 'auto',
  border: 0,
  radius: 0,
  shadow: 0,
  chrome: false,
  zoom: 1,
  quality: 'high',
  cursorSize: 0.9,
  travel: 0.8,
  pacing: 'original',
}
export async function setup(page) {
  const dir = new URL('../dist/studio/', import.meta.url)
  const origin = 'https://studio.test/'
  for (const file of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile()) continue
    const name = (file.parentPath.endsWith('assets') ? 'assets/' : '') + file.name
    await page.route(origin + name, (route) =>
      route.fulfill({ path: fileURLToPath(new URL(name, dir)) }),
    )
  }
  await page.goto(origin + 'index.html')
  await page.getByRole('button', { name: 'Forma headphones' }).waitFor()
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map((i) => i.decode()))
  })
}
export default async function run(page) {
  await page.waitForTimeout(1100)
  await page.getByRole('button', { name: 'Examples' }).click()
  await page.waitForTimeout(1550)
  await page.locator('.example').filter({ hasText: 'Orbit analytics' }).click()
  await page.getByRole('button', { name: 'Orbit analytics', exact: true }).waitFor()
  await page.waitForTimeout(1100)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForTimeout(700)
}
