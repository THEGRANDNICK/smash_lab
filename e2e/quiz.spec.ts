import { expect, finishQuiz, open, resultTension, test } from './helpers.js'

// These check that Find my string WORKS, not which string it picks: that belongs in the
// recommendation tests, so a better algorithm must not need changes here.

for (const quiz of ['#finder', '#finder-detailed']) {
  for (const pick of ['first', 'last', 'skip'] as const) {
    test(`${quiz} reaches a result when answering "${pick}"`, async ({ page }) => {
      await open(page, quiz)
      const questions = await finishQuiz(page, pick)
      expect(questions.length).toBeGreaterThan(1)
      expect(new Set(questions).size, 'no question is asked twice').toBe(questions.length)
      await expect(resultTension(page)).toBeVisible()
    })
  }
}

test('the same answers give the same result', async ({ page, context }) => {
  await open(page, '#finder')
  await finishQuiz(page, 'first')
  const again = await context.newPage()
  await open(again, '#finder')
  await finishQuiz(again, 'first')
  const heading = await page.getByRole('main').getByRole('heading', { level: 1 }).textContent()
  await expect(again.getByRole('main').getByRole('heading', { level: 1 })).toHaveText(heading ?? '')
})

test('the browser back button returns to the previous question', async ({ page }) => {
  await open(page, '#finder')
  const title = page.getByRole('main').getByRole('heading', { level: 1 })
  const first = (await title.textContent()) ?? ''
  await page.getByRole('main').getByRole('radio').first().click()
  await expect(title.filter({ hasText: first })).toHaveCount(0)
  await page.goBack()
  await expect(title).toHaveText(first)
})

test('a result survives a reload', async ({ page }) => {
  await open(page, '#finder')
  await finishQuiz(page, 'first')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  const result = (await heading.textContent()) ?? ''
  await page.reload()
  await expect(heading).toHaveText(result)
})

test('a broken share link explains itself', async ({ page }) => {
  await page.goto('#result/not-a-real-result')
  await expect(page.getByRole('main')).toContainText("couldn't be read")
})

test('fine-tuning says when a limit stops the tension, not the answers', async ({ page }) => {
  await open(page, '#finder')
  await finishQuiz(page, 'skip')
  await page.getByText('Fine-tune your tension').click()
  const status = page.getByRole('status').filter({ hasText: 'Your tension' })
  await page.getByLabel('Your current tension').or(page.locator('details[open] input:not([type=checkbox])')).first().fill('14')
  await page.getByRole('button', { name: /more control/ }).click()
  await expect(status).toContainText('Your answers point to')
})

test('another brand can be chosen and left again', async ({ page }) => {
  await open(page, '#finder')
  await finishQuiz(page, 'first')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  const first = (await heading.textContent()) ?? ''
  await page.getByRole('region', { name: 'From other brands' }).getByRole('button').first().click()
  await expect(heading).not.toHaveText(first)
  await page.getByRole('region', { name: 'From other brands' }).getByRole('button').first().click()
  await expect(heading).toHaveText(first)
})

test('a brand with one string shows its numbers instead of a ranking', async ({ page }) => {
  await open(page, '#finder')
  await finishQuiz(page, 'last')
  await page.getByRole('region', { name: 'From other brands' }).getByRole('button', { name: /Ashaway/ }).click()
  const main = page.getByRole('main')
  await expect(main).toContainText('Our only Ashaway string')
  await expect(main).not.toContainText('Also a good fit')
  await page.getByText(/^Why /).click()
  await expect(main.getByRole('row', { name: /Comfort/ })).toContainText('not rated')
})
