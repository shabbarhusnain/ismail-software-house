import { expect, test } from '@playwright/test'

test('home, services, work, booking and 404 render without blank screen', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('digital products')

  await page.goto('/services')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Services')

  await page.goto('/work')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('work')

  await page.goto('/booking')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('conversation')

  await page.goto('/this-page-does-not-exist')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Page not found')
})

test('theme toggle is visible and switches theme on phone and desktop', async ({ page }) => {
  await page.goto('/')
  const toggle = page.getByRole('button', { name: /switch to (light|dark) theme/i })
  await expect(toggle).toBeVisible()
  const before = await page.locator('html').getAttribute('data-theme')
  await toggle.click()
  const after = await page.locator('html').getAttribute('data-theme')
  expect(after).not.toBe(before)
})
