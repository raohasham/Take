import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const privateFields = [
  '[data-private]',
  '[data-take-mask]',
  'input[type="password"]',
  'input[type="email"]',
  'input[type="tel"]',
  '[autocomplete~="email" i]',
  '[autocomplete~="tel" i]',
  '[autocomplete~="current-password" i]',
  '[autocomplete~="new-password" i]',
  '[autocomplete~="one-time-code" i]',
  '[autocomplete*="cc-" i]',
].join(',')

// This function runs in each browser document. A constructed stylesheet covers
// new matches before paint, without changing values, focus or event handlers.
function install({ selectors, key }: { selectors: string[]; key: string }) {
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(
    '* { transition: none !important; background: #000 !important; filter: brightness(0) !important; color: transparent !important; caret-color: transparent !important; text-shadow: none !important; }',
  )
  const rule = sheet.cssRules[0] as CSSStyleRule
  for (const selector of selectors) {
    if (!selector.trim() || !CSS.supports('selector(:is(' + selector + '))'))
      throw new Error('Invalid mask selector')
    try {
      document.querySelector(selector)
    } catch {
      throw new Error('Invalid mask selector')
    }
  }
  // Setting selectorText never parses the supplied selectors as declarations.
  rule.selectorText = selectors.join(',')
  if (rule.selectorText === '*' && !selectors.includes('*'))
    throw new Error('Invalid mask selector')
  Object.defineProperty(document, key, { value: sheet, configurable: true })
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
}

export async function maskPage(page: Page, sensitive: boolean, mask: string[]) {
  if (!Array.isArray(mask) || !mask.every((s) => typeof s === 'string'))
    throw new Error('Expected mask to be an array of CSS selectors')
  const selectors = sensitive ? [privateFields, ...mask] : mask
  if (!selectors.length) return
  const key = 'take-' + randomUUID()
  const script = await page.addInitScript(install, { selectors, key })
  const cleanup = async () => {
    await script.dispose().catch(() => {})
    await Promise.all(
      page.frames().map((frame) =>
        frame
          .evaluate((key) => {
            const sheet = Reflect.get(document, key)
            if (!sheet) return
            document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
              (item) => item !== sheet,
            )
            Reflect.deleteProperty(document, key)
          }, key)
          .catch(() => {}),
      ),
    )
  }
  try {
    await Promise.all(page.frames().map((frame) => frame.evaluate(install, { selectors, key })))
    // Drain the pre-mask compositor frame before enabling the screencast.
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    )
    return cleanup
  } catch (error) {
    await cleanup()
    throw error
  }
}
