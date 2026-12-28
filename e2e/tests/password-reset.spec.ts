import { expect, fillSignIn, OWNER, signIn, test } from './fixtures'

test('an administrator helps someone who forgot their password', async ({ browser, page, account }) => {
  await page.context().clearCookies()
  await page.goto('/signin')
  await page.getByRole('button', { name: 'Forgot your password?' }).click()
  await expect(page.getByText('Ask an administrator of this site for a reset link.')).toBeVisible()

  const admin = await (await browser.newContext()).newPage()
  await signIn(admin, OWNER.email, OWNER.password)
  await expect(admin).not.toHaveURL(/\/signin/)
  await admin.goto('/account/users')
  await admin
    .locator('li, tr, div')
    .filter({ hasText: account.email })
    .filter({ has: admin.getByRole('button', { name: 'Create password reset link' }) })
    .last()
    .getByRole('button', { name: 'Create password reset link' })
    .click()
  const dialog = admin.getByRole('dialog')
  await expect(dialog).toContainText(account.email)
  const link = await dialog.getByRole('textbox').inputValue()
  await admin.context().close()

  await page.goto(link)
  await page.getByLabel('New Password', { exact: true }).fill('a-new-password')
  await page.getByLabel('Confirm').fill('a-new-password')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await fillSignIn(page, account.email, 'a-new-password')
  await expect(page).not.toHaveURL(/\/signin/)

  // The link works once.
  await page.goto('/')
  await page.goto(link)
  await page.getByLabel('New Password', { exact: true }).fill('another-password')
  await page.getByLabel('Confirm').fill('another-password')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('alert')).toContainText('already used')
})
