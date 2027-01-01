import { openExample } from './site.mjs'

export const viewport = { width: 1440, height: 864 }
export const style = {
  theme: 'sand',
  chrome: false,
  zoom: 1.12,
  shadow: 34,
  radius: 15,
  padding: 7,
  camera: 'fit',
  cursorSize: 0.86,
  hideIdle: 0.66,
  travel: 0.94,
  zoomIn: 1.15,
  zoomOut: 1.05,
  hold: 0.48,
  quality: 'high',
  leadOut: 0.65,
}
export async function setup(page) {
  await openExample(page, 'forma/index.html', [
    'forma/citrus.png',
    'forma/carbon.png',
    'forma/titanium.png',
  ])
}
export default async function run(page) {
  for (const [name, wait] of [
    ['Graphite', 1900],
    ['Titanium', 1550],
    ['Citrus', 1600],
    ['Add to bag', 1900],
    ['Continue shopping', 2100],
  ]) {
    await page.waitForTimeout(wait)
    await page.getByRole('button', { name }).click()
  }
  await page.locator('#count').filter({ hasText: '1' }).waitFor()
  await page.waitForTimeout(950)
}
