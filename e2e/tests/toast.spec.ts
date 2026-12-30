import type { Page } from '@playwright/test'
import { expect, signIn, test } from './fixtures'

const failedSignIn = (page: Page) => signIn(page, 'nobody@example.com', 'not-the-password')

test('a toast counts down and closes, but not under the pointer', async ({ page }) => {
  await failedSignIn(page)
  const toast = page.getByRole('listitem').filter({ hasText: 'Sign in failed' })
  await expect(toast).toBeVisible()

  await toast.hover()
  const bar = toast.getByTestId('toast-countdown')
  const width = async () => (await bar.boundingBox())!.width
  await expect(bar).toHaveCSS('animation-play-state', 'paused')
  const paused = await width()
  await page.waitForTimeout(5500)
  expect(await width()).toBe(paused)

  await page.mouse.move(0, 0)
  await expect.poll(width).toBeLessThan(paused)
  await expect(toast).toHaveCount(0, { timeout: 7000 })
})

test('closing a toast leaves the dialog under it open', async ({ page, account }) => {
  void account
  await page.goto('/account/account')
  await page.getByRole('button', { name: 'Change password' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Save' }).click()

  // An open dialog hides the rest of the page from roles, toasts excepted.
  const toast = page.getByRole('listitem').filter({ has: page.getByTestId('toast-countdown') })
  await toast.getByRole('button', { name: 'Close' }).click()
  await expect(toast).toHaveCount(0)
  await expect(dialog).toBeVisible()
})
