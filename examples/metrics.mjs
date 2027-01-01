import { openExample } from './site.mjs'
export const viewport = { width: 1440, height: 864 }
export const style = {
  theme: 'carbon',
  barStyle: 'dark',
  zoom: 1.15,
  padding: 7,
  border: 1,
  shadow: 52,
  hideIdle: 0.8,
  rippleColor: '#93ffcc',
  camera: 'fit',
  travel: 0.94,
  quality: 'high',
  leadOut: 0.5,
}
export async function setup(page) {
  await openExample(page, 'metrics.html')
}
export default async function run(page) {
  for (const name of ['90 days', 'Compare period', 'Year', 'Inspect peak', '30 days']) {
    await page.waitForTimeout(1850)
    await page.getByRole('button', { name }).click()
  }
  await page.getByText('$84,620', { exact: true }).waitFor()
}
