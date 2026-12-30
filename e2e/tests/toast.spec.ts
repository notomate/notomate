import { expect, newAccount, signIn, test } from './fixtures'

test('a toast counts down and closes, but not under the pointer', async ({ page }) => {
  await signIn(page, newAccount().email, 'not-the-password')
  const toast = page.getByRole('listitem').filter({ hasText: 'Sign in failed' })
  await expect(toast).toBeVisible()

  // Hovering while it slides in could miss where it ends up.
  await expect(toast).toHaveCSS('transform', 'none')
  await toast.hover()
  const bar = toast.getByTestId('countdown')
  const width = async () => (await bar.boundingBox())!.width
  await expect(bar).toHaveCSS('animation-play-state', 'paused')
  const paused = await width()
  await page.waitForTimeout(5500)
  // The pause takes effect a frame later, so allow for a little movement.
  expect(await width()).toBeGreaterThan(paused * 0.9)

  await page.mouse.move(0, 0)
  await expect.poll(width).toBeLessThan(paused * 0.9)
  await expect(toast).toHaveCount(0, { timeout: 7000 })
})

test('closing a toast leaves the dialog under it open', async ({ page, account }) => {
  void account
  await page.goto('/account/account')
  await page.getByRole('button', { name: 'Change password' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Save' }).click()

  // An open dialog hides the rest of the page from roles, toasts excepted.
  const toast = page.getByRole('listitem').filter({ has: page.getByTestId('countdown') })
  await toast.getByRole('button', { name: 'Close' }).click()
  await expect(toast).toHaveCount(0)
  await expect(dialog).toBeVisible()
})

test('the upload panel counts down and closes once everything is uploaded', async ({ page, workspace }) => {
  await page.goto(`${workspace.path}/files`)
  await page.locator('input[type=file]').first().setInputFiles({
    name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from('water the garden'),
  })
  const panel = page.getByRole('region').filter({ has: page.getByTestId('countdown') })
  await expect(panel).toContainText('plan.txt')
  await expect(panel).toHaveCount(0, { timeout: 8000 })
})
