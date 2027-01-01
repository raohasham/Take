import { openExample } from './site.mjs'
export const viewport = { width: 1200, height: 700 }
export const style = {
  theme: 'lagoon',
  zoom: 1.13,
  padding: 7,
  barStyle: 'light',
  camera: 'fit',
  cursorSize: 0.86,
  travel: 0.94,
  hideIdle: 0.8,
  quality: 'high',
  leadOut: 0.7,
  edits: { 0: { zoom: 1.04 }, 1: { zoom: 1.12 }, 2: { zoom: 1.12 }, 3: { zoom: 1.04 } },
}
export async function setup(page) {
  await openExample(page, 'trip.html', ['dolomites.png'])
}
export default async function run(page) {
  // A few beats give the audience time to read the itinerary.
  await page.waitForTimeout(1800)
  await page.getByRole('button', { name: 'Explore trip' }).click()
  await page.waitForTimeout(2000)
  await page.getByText('Day 2 · Tre Cime').click()
  await page.waitForTimeout(2200)
  await page.getByRole('button', { name: 'Save itinerary' }).click()
  await page.getByRole('button', { name: 'Itinerary saved' }).waitFor()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByText('Saved', { exact: true }).waitFor()
  await page.waitForTimeout(1200)
}
