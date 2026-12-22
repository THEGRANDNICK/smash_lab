import { AxeBuilder } from '@axe-core/playwright'
import { PAGES, expect, open, test } from './helpers.js'

for (const path of PAGES) {
  test(`page "${path || 'home'}" opens, fits the screen and is accessible`, async ({ page }) => {
    // Reduced motion, so nothing is measured half faded in.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page, path)
    await expect(page).toHaveTitle(/Smash Lab/)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow, 'pixels the page is wider than the screen').toBeLessThanOrEqual(0)

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme)
      await page.waitForTimeout(400) // colours fade between themes
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
      const serious = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
      expect.soft(serious, `serious accessibility problems in the ${colorScheme} theme`).toEqual([])
    }
  })
}

test('an unknown address shows a helpful page', async ({ page }) => {
  await page.goto('no-such-page/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText("doesn't exist")
})

test('the list opens a string and the browser goes back', async ({ page }) => {
  await open(page, '#compare')
  const first = page.getByRole('article').first().getByRole('link').first()
  const name = (await first.textContent())?.trim() ?? ''
  expect(name).not.toBe('')
  await first.click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name)
  await page.goBack()
  await expect(page.getByRole('article').first()).toBeVisible()
})

test('the brand filter only leaves strings of that brand', async ({ page }) => {
  await open(page, '#compare')
  const before = await page.getByRole('article').count()
  await page.getByRole('combobox', { name: 'Filter by brand' }).selectOption('Victor')
  const cards = page.getByRole('article')
  await expect.poll(() => cards.count()).toBeLessThan(before)
  const texts = await cards.allTextContents()
  expect(texts.length).toBeGreaterThan(0)
  for (const text of texts) expect(text).toContain('Victor')
})

test('string tiles hold their buttons, and those are big enough to tap', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 })
    await open(page, '#compare')
    const problems = await page.getByRole('article').evaluateAll((tiles) =>
      tiles.flatMap((tile) => {
        const edge = tile.getBoundingClientRect().right
        return [...tile.querySelectorAll('a, button')]
          .filter((el) => el.getBoundingClientRect().right > edge + 1 || el.getBoundingClientRect().height < 39.5)
          .map((el) => el.textContent?.trim())
      }),
    )
    expect(problems, `at ${width} px`).toEqual([])
  }
})

test('the start page shows a few strings and leads to all of them', async ({ page }) => {
  await open(page, '')
  const tiles = page.locator('section[aria-labelledby="popular-heading"]').getByRole('article')
  const few = await tiles.count()
  expect(few).toBeGreaterThan(0)
  expect(few).toBeLessThanOrEqual(4)
  await expect(tiles.first()).toContainText('Shock absorption')
  await page.getByRole('button', { name: /^Browse all/ }).click()
  await expect(page.getByRole('heading', { name: 'Browse every string' })).toBeVisible()
  expect(await page.getByRole('article').count()).toBeGreaterThan(few)
})
