import { test as base, expect, type Page } from '@playwright/test'

/** Every test fails if the page throws or logs an error, whatever else it checks. */
export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text())
      })
      await use()
      expect(errors, 'errors in the browser console').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

/** The public pages, by address. */
export const PAGES = ['', '#compare', '#workshop', '#knowledge', '#finder', '#impressum', '#datenschutz', 'strings/', 'strings/yonex-bg80/']

/** Opens a page and waits until the app has drawn its main heading. */
export async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 }).first()).toBeAttached()
}

const question = (page: Page) => page.getByRole('main').getByRole('heading', { level: 1 })
/** A result always names a tension, e.g. "11.0 kg". */
export const resultTension = (page: Page) => page.getByRole('main').getByText(/\d+(\.\d)?\s*kg/).first()

/**
 * Answers the quiz to the end, whatever the questions are: it reads the screen instead of knowing
 * the question list, so questions can be added, reworded or reordered without touching this.
 * Returns the questions it saw.
 */
export async function finishQuiz(page: Page, pick: 'first' | 'last' | 'skip'): Promise<string[]> {
  const main = page.getByRole('main')
  const skip = main.getByRole('button', { name: /^Skip →/ })
  const seen: string[] = []
  for (let i = 0; i < 20; i++) {
    const title = (await question(page).textContent()) ?? ''
    seen.push(title)
    const single = main.getByRole('radio')
    const multi = main.getByRole('checkbox')
    if (pick !== 'skip' && (await single.count()) > 0) {
      await single[pick]().click()
    } else if (pick !== 'skip' && (await multi.count()) > 0) {
      await multi[pick]().click()
      await main.getByRole('button', { name: /^Continue/ }).click()
    } else {
      await skip.click()
    }
    // Either the next question or, after the last one, the result replaces this one.
    await expect(question(page).filter({ hasText: title })).toHaveCount(0)
    await expect(question(page)).toHaveCount(1, { timeout: 15_000 })
    if ((await skip.count()) === 0) return seen
  }
  throw new Error(`The quiz never reached a result. Questions seen: ${seen.join(' | ')}`)
}
