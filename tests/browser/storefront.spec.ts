import { expect, test } from '@playwright/test'

const fixtureUrl = 'http://127.0.0.1:54329/__test/fixtures'

test.beforeEach(async ({ request }) => {
  await request.post(fixtureUrl, { data: { empty: false } })
})

test('public navigation and catalog controls work on a mobile viewport', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /good things have good stories/i })).toBeVisible()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Discover' }).click()
  await expect(page).toHaveURL(/#discover$/)

  const catalogSearch = page.getByRole('textbox', { name: 'Search catalog' })
  await catalogSearch.fill('Tote')
  await expect(page.getByRole('link', { name: 'Market Tote', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Stoneware Cup', exact: true })).toHaveCount(0)

  await catalogSearch.fill('')
  await page.getByLabel('Category').selectOption('ceramics')
  await expect(page.getByRole('link', { name: 'Stoneware Cup', exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Market Tote', exact: true })).toHaveCount(0)
  await page.getByRole('link', { name: 'Stoneware Cup', exact: true }).click()
  await expect(page).toHaveURL(/\/products\/stoneware-cup$/)
  await expect(page.getByRole('heading', { name: 'Stoneware Cup' })).toBeVisible()
})

test('catalog search exposes and clears the empty-filter state', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('textbox', { name: 'Search catalog' }).fill('not-in-the-catalog')
  await expect(page.getByText('No finds match those filters.')).toBeVisible()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByRole('link', { name: 'Stoneware Cup', exact: true })).toBeVisible()
})

test('empty service response shows the curated catalog empty state', async ({ page, request }) => {
  await request.post(fixtureUrl, { data: { empty: true } })
  await page.goto('/')
  await expect(page.getByText('The collection is being curated.')).toBeVisible()
})

test('sign-up form exposes required fields and browser validation', async ({ page }) => {
  await page.goto('/auth/sign-up')
  const name = page.getByRole('textbox', { name: 'Your name' })
  const email = page.getByRole('textbox', { name: 'Email address' })
  await expect(name).toHaveAttribute('required', '')
  await expect(email).toHaveAttribute('required', '')
  await expect(page.getByLabel('New password')).toHaveAttribute('minlength', '8')
  await expect(name).toHaveJSProperty('validity.valid', false)
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible()
})

test('storefront remains within a narrow mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 369, height: 560 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /good things have good stories/i })).toBeVisible()
  const dimensions = await page.evaluate(() => ({
    viewportWidth: document.documentElement.clientWidth,
    documentWidth: document.documentElement.scrollWidth,
  }))
  expect(dimensions.documentWidth).toBeLessThanOrEqual(dimensions.viewportWidth)
  await expect(page.getByRole('link', { name: 'View your shopping bag' })).toBeVisible()
})
