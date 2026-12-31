import { expect, newAccount, test } from './fixtures'

const member = async (request: import('@playwright/test').APIRequestContext) =>
  (await (await request.get('/api/v1/me')).json()) as { id: string; name: string }

test('a member with brackets in their name can be mentioned in a comment', async ({ page, browser, workspace }) => {
  const account = newAccount()
  account.username = `Bob [QA] ${account.username}`
  const other = await browser.newContext({ baseURL: 'http://localhost:4173' })
  await expect(async () => {
    expect((await other.request.post('/api/v1/signup', { data: account })).ok()).toBe(true)
  }).toPass({ timeout: 60_000, intervals: [2_000] })
  const { id: userId } = await member(other.request)
  await other.close()
  await page.request.post(`${workspace.api}/members`, { data: { email: account.email, role: 'user' } })

  const noteId = await workspace.createNote('Mentions', 'First line')
  const comments = `${workspace.api}/notes/${noteId}/comments`
  // Written before names were escaped.
  await page.request.post(comments, { data: { body: `@[${account.username}](${userId}) old` } })

  await page.goto(`${workspace.path}/notes/${noteId}`)
  await page.getByRole('button', { name: /comments/i }).first().click()
  const mentions = page.locator(`.note-comment-mention[data-user-id="${userId}"]:visible`)
  await expect(mentions).toHaveText([`@${account.username}`])

  await page.locator('button:visible', { hasText: 'Add a comment...' }).click()
  const composer = page.locator('textarea:focus')
  await composer.pressSequentially('@bob')
  await page.getByText(account.email).click()
  await composer.pressSequentially('new')
  const posted = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/comments'))
  await composer.locator('xpath=ancestor::div[contains(@class,"items-end")][1]/button').click()
  const { body } = await (await posted).json()
  expect(body).toBe(`@[${account.username.replace('[QA]', '\\[QA\\]')}](${userId}) new`)
  await expect(mentions).toHaveText([`@${account.username}`, `@${account.username}`])

  // Editing shows the name, not the stored token.
  await page.locator('button.ml-auto:visible').first().click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  await expect(page.locator('textarea:focus')).toHaveValue(new RegExp(`^@Bob \\[QA\\] ${account.username.slice(9)} (old|new)$`))
})
