import { fileURLToPath } from 'node:url'
/** @param {import('@playwright/test').Page} page */
export async function trip(page) {
  for (const asset of ['trip.html', 'dolomites.png']) {
    await page.route('https://roam.test/' + asset, (route) =>
      route.fulfill({ path: fileURLToPath(new URL(asset, import.meta.url)) }),
    )
  }
  await page.goto('https://roam.test/trip.html')
  await page.evaluate(() => document.fonts.ready)
  // A few beats give the audience time to read the itinerary.
  await page.waitForTimeout(1800)
  await page.getByRole('button', { name: 'Explore trip' }).click()
  await page.waitForTimeout(1450)
  await page.getByText('Day 2 · Tre Cime').click()
  await page.waitForTimeout(2200)
  await page.getByRole('button', { name: 'Save itinerary' }).click()
  await page.getByRole('button', { name: '✓ Itinerary saved' }).waitFor()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByText('Saved', { exact: true }).waitFor()
  await page.waitForTimeout(1200)
}
