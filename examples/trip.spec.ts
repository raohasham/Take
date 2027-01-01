import { test, expect } from '@playwright/test'
import { trip } from './trip.mjs'
test('Plan a Dolomites trip', async ({ page }) => {
  await trip(page)
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
})
