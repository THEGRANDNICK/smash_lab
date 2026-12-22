import { expect, test } from './helpers.js'

// What search engines get: plain HTML files, read here without running the app.

test('every address in the sitemap is a real page with its own title', async ({ request, baseURL }) => {
  const sitemap = await (await request.get('sitemap.xml')).text()
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  expect(urls.length).toBeGreaterThan(2)
  const titles = await Promise.all(
    urls.map(async (url) => {
      const path = new URL(url).pathname.replace('/smash_lab/', '')
      const html = await (await request.get(`${baseURL}${path}`)).text()
      expect(html, `canonical address of ${url}`).toContain(`<link rel="canonical" href="${url}"`)
      return html.match(/<title>([^<]+)<\/title>/)?.[1]
    }),
  )
  expect(titles).not.toContain(undefined)
  expect(new Set(titles).size, 'titles are all different').toBe(urls.length)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('a string page still shows its content', async ({ page }) => {
    await page.goto('strings/yonex-bg80/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('BG80')
  })
})
