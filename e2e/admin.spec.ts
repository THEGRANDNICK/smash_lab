import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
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
  await expect(page.getByRole('link', { name: 'New string' })).toBeVisible()
  return github
}

async function changeFirstStock(page: Page): Promise<void> {
  const status = page.getByLabel(/^Stock of /).first()
  await status.selectOption((await status.inputValue()) === 'low-stock' ? 'in-stock' : 'low-stock')
  await expect(page.getByText('1 edit not published')).toBeVisible()
}

const published = (github: FakeGithub) => JSON.parse(github.file('main')!) as Content
const draft = (github: FakeGithub) => JSON.parse(github.file('admin-edits')!) as Content
const stock = (github: FakeGithub) => published(github).inventory.map((r) => r.stock_status)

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

test('admin: one page changes everything about a string, in one save', async ({ page }) => {
  const github = await login(page)
  const string = published(github).strings[0]
  await page.getByRole('link', { name: string.name }).first().click()
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0)

  await page.getByRole('group', { name: 'Stock' }).getByRole('button', { name: 'Low' }).click()
  await page.getByText('Name and details').click()
  await page.getByLabel('Description').fill('A new text.')
  await page.getByText('Our ratings', { exact: true }).click()
  await page.getByLabel('In your own words').fill('Feels great.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Saved.')).toBeVisible()
  await expect(page.getByText('1 edit not published')).toBeVisible()

  const saved = draft(github)
  expect(saved.strings.find((s) => s.id === string.id)).toMatchObject({ description: 'A new text.', repulsion: string.repulsion, tension_meta: string.tension_meta })
  expect(saved.inventory.find((r) => r.string_id === string.id)?.stock_status).toBe('low-stock')
  expect(saved.specialist_profiles.find((r) => r.string_id === string.id)?.subjective_notes).toBe('Feels great.')
})

test('admin: a mistake opens the right drawer and saves nothing', async ({ page }) => {
  const github = await login(page)
  await page.getByLabel(/^Stock of /).first().waitFor()
  await page.locator('a[href^="#admin/string/"]').first().click()
  await page.getByText("Maker's ratings").click()
  await page.getByLabel('Control, exact value').fill('99')
  await page.getByText("Maker's ratings").click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('Control must be between 0 and 11.')).toBeVisible()
  expect(Object.keys(github.refs)).toEqual(['main'])
  await page.getByRole('button', { name: '← All strings' }).click()
  await page.getByRole('button', { name: 'Leave without saving?' }).click()
  await expect(page.getByLabel('Search strings')).toBeVisible()
})

test('admin: adds a string and deletes it again', async ({ page }) => {
  const github = await login(page)
  await page.getByRole('link', { name: 'New string' }).click()
  await page.getByLabel('Brand').fill('Test')
  await page.getByLabel('Name', { exact: true }).fill('One')
  await page.getByLabel('Best at').selectOption('control')
  for (const rating of ['Repulsion', 'Control', 'Durability', 'Hitting sound']) await page.getByLabel(`${rating}, exact value`).fill('7,5')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'One' })).toBeVisible()
  expect(draft(github).strings.at(-1)).toMatchObject({ id: 'test-one', control: 7.5 })
  await page.getByRole('button', { name: 'Delete string' }).click()
  await page.getByRole('button', { name: /^Really delete/ }).click()
  await expect(page.getByLabel('Search strings')).toBeVisible()
  await expect.poll(() => draft(github).strings.some((s) => s.id === 'test-one')).toBe(false)
})

test('admin: the list and a string page are usable by everyone', async ({ page }) => {
  await login(page)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
  await page.locator('a[href^="#admin/string/"]').first().click()
  await page.getByText('Our ratings', { exact: true }).click()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
})
