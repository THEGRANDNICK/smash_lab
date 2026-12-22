import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { FakeGithub } from '../src/lib/fakeGithub.testing.js'
import type { Content } from '../src/types/content.js'
import { expect, open, test } from './helpers.js'

const FILE = 'src/data/content.json'

/** Opens the admin area logged in, with every GitHub request answered in memory. */
async function login(page: Page): Promise<FakeGithub> {
  const github = new FakeGithub(readFileSync(FILE, 'utf-8'))
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const { status, json } = github.handle(request.method(), request.url(), request.headers().authorization, request.postDataJSON() ?? {})
    await route.fulfill({ status, headers, body: status === 204 ? undefined : JSON.stringify(json), contentType: 'application/json' })
  })
  await open(page, '#admin')
  await page.getByLabel('GitHub token').fill(github.token)
  await page.getByRole('button', { name: 'Connect' }).click()
  await page.getByRole('button', { name: 'Stock', exact: true }).click()
  return github
}

async function changeFirstStock(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click()
  const status = page.getByLabel('Stock status')
  await status.selectOption((await status.inputValue()) === 'low-stock' ? 'in-stock' : 'low-stock')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('1 saved edit, not on the site yet')).toBeVisible()
}

const stock = (github: FakeGithub) => (JSON.parse(github.file('main')!) as Content).inventory.map((r) => r.stock_status)

test('admin: an edit reaches the site only after Publish', async ({ page }) => {
  const github = await login(page)
  const before = stock(github)
  await changeFirstStock(page)
  expect(stock(github)).toEqual(before)
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(page.getByText('Published.')).toBeVisible()
  expect(stock(github).filter((s, i) => s !== before[i])).toHaveLength(1)
})

test('admin: Discard throws the edit away', async ({ page }) => {
  const github = await login(page)
  const before = stock(github)
  await changeFirstStock(page)
  await page.getByRole('button', { name: 'Discard' }).click()
  await page.getByRole('button', { name: 'Yes, discard all' }).click()
  await expect(page.getByText('Edits discarded.')).toBeVisible()
  expect(stock(github)).toEqual(before)
  expect(Object.keys(github.refs)).toEqual(['main'])
})
