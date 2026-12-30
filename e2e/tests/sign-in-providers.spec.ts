import { Page } from '@playwright/test'
import { expect, fillSignIn, newAccount, test } from './fixtures'

const allowAs = async (page: Page, email: string) => {
  await expect(page).toHaveURL(/127\.0\.0\.1:4180/)
  await page.getByLabel('Email').fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
}

test('sign up with another service, set a password, then unlink it', async ({ page }) => {
  const { email } = newAccount()
  await page.goto('/signup')
  await page.getByRole('button', { name: 'Continue with Test ID' }).click()
  await allowAs(page, email)
  await expect(page).toHaveURL(/\/(home|workspace-setup)/)

  // Signing in again finds the same account.
  await page.context().clearCookies()
  await page.goto('/signin')
  await page.getByRole('button', { name: 'Continue with Test ID' }).click()
  await allowAs(page, email)
  await expect(page).toHaveURL(/\/(home|workspace-setup)/)
  await page.request.post('/api/v1/workspaces', { data: { name: 'Mine' } })

  await page.goto('/account/account')
  page.on('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: `Unlink ${email}` }).click()
  await expect(page.getByText('Set a password first').first()).toBeVisible()

  await page.getByRole('button', { name: 'Set a password' }).click()
  await page.getByLabel('New Password', { exact: true }).fill('my-first-password')
  await page.getByLabel('Confirm').fill('my-first-password')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('button', { name: 'Change Password' })).toBeVisible()
  await page.getByRole('button', { name: `Unlink ${email}` }).click()
  await expect(page.getByRole('button', { name: `Unlink ${email}` })).toBeHidden()

  await page.context().clearCookies()
  await page.goto('/signin')
  await fillSignIn(page, email, 'my-first-password')
  await expect(page).not.toHaveURL(/\/signin/)
})

test('link two accounts of one service and sign in with either', async ({ page, account, workspace }) => {
  void workspace
  // An account with the same email is not let in by itself.
  await page.context().clearCookies()
  await page.goto('/signin')
  await page.getByRole('button', { name: 'Continue with Test ID' }).click()
  await allowAs(page, account.email)
  await expect(page.getByRole('alert')).toContainText('already exists')
  await fillSignIn(page, account.email, account.password)
  await expect(page).toHaveURL(/\/home/)

  const emails = [`home-${account.email}`, `work-${account.email}`]
  await page.goto('/account/account')
  for (const email of emails) {
    await page.getByRole('button', { name: 'Link Test ID' }).click()
    await allowAs(page, email)
    await expect(page).toHaveURL(/\/account\/account$/)
    await expect(page.getByText('Test ID account linked').first()).toBeVisible()
    await expect(page.getByRole('button', { name: `Unlink ${email}` })).toBeVisible()
  }

  for (const email of emails) {
    await page.context().clearCookies()
    await page.goto('/signin')
    await page.getByRole('button', { name: 'Continue with Test ID' }).click()
    await allowAs(page, email)
    await expect(page).toHaveURL(/\/home/)
    expect((await (await page.request.get('/api/v1/me')).json()).email).toBe(account.email)
  }
})

test('turning back at the other service says so', async ({ page }) => {
  await page.goto('/signin')
  await page.getByRole('button', { name: 'Continue with Test ID' }).click()
  await page.getByRole('link', { name: 'Deny' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await expect(page.getByRole('alert')).toContainText('cancelled')
})
