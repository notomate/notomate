import { expect, fillSignIn, newAccount, signIn, test } from './fixtures'

test('sign up, name a workspace and land on it', async ({ page }) => {
  const account = newAccount()
  await page.goto('/signup')
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Username').fill(account.username)
  await page.locator('#password').fill(account.password)
  await page.locator('#confirmPassword').fill(account.password)
  await page.getByRole('button', { name: 'Sign up' }).click()
  await expect(page).toHaveURL(/\/signin/)
  await fillSignIn(page, account.email, account.password)

  await page.locator('#workspace-name').fill('Garden')
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/\/(home|workspaces\/)/)
  await expect(page.getByText('Garden').first()).toBeVisible()
})

test('a wrong password is refused, the right one signs in', async ({ page, context, account, workspace }) => {
  await context.clearCookies()
  await signIn(page, account.email, 'not-the-password')
  await expect(page.getByText('Sign in failed').first()).toBeVisible()

  await signIn(page, account.email, account.password)
  await expect(page).toHaveURL(/\/home/)
  await page.goto(workspace.path)
  await expect(page.getByRole('button', { name: 'New Note' }).first()).toBeVisible()
})

test('too many wrong passwords lock the account for a while', async ({ page, context, account }) => {
  await context.clearCookies()
  for (let i = 0; i < 5; i++) {
    const answer = page.waitForResponse('**/api/v1/signin')
    await signIn(page, account.email, 'not-the-password')
    expect((await answer).status()).toBe(401)
  }
  await signIn(page, account.email, account.password)
  await expect(page.getByText('please try again in 15 min').first()).toBeVisible()
})

test('a page behind sign-in sends visitors to sign in', async ({ page }) => {
  await page.goto('/home')
  await expect(page).toHaveURL(/\/signin/)
})
