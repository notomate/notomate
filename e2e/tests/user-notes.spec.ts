import { expect, newAccount, signUp, test, Workspace } from './fixtures'

test('a visitor sees only public notes, and Back leads to the search', async ({ page, workspace, account, browser }) => {
  const word = `walk${Date.now()}`
  const id = await workspace.createNote('Trail', `Public ${word}`, 'public')
  await workspace.createNote('Plan', `Private ${word}`, 'private')
  await workspace.createNote('Team', `Workspace ${word}`, 'workspace')
  const me = await (await page.request.get('/api/v1/me')).json()

  // Signed out, as anyone with the link may be.
  const visitor = await (await browser.newContext({ locale: 'en-US' })).newPage()
  await visitor.goto('/explore')
  await visitor.getByPlaceholder('Search public notes').fill(word)
  await expect(visitor).toHaveURL(new RegExp(`/explore\\?q=${word}$`))
  await visitor.getByRole('link', { name: account.username }).click()
  await expect(visitor).toHaveURL(new RegExp(`/users/${me.id}$`))
  await expect(visitor.getByRole('heading', { name: account.username })).toBeVisible()
  await expect(visitor.getByRole('definition')).toHaveText('1')
  await expect(visitor.getByText(`Public ${word}`)).toBeVisible()
  await expect(visitor.getByText(`Private ${word}`)).toBeHidden()
  await expect(visitor.getByText(`Workspace ${word}`)).toBeHidden()

  // A note opened here leads back here, and the browser's Back to the search.
  await visitor.getByTitle('Open').click()
  await expect(visitor).toHaveURL(new RegExp(`/explore/notes/${id}$`))
  await visitor.getByRole('link', { name: 'Back' }).click()
  await expect(visitor).toHaveURL(new RegExp(`/users/${me.id}$`))
  await visitor.goBack()
  await expect(visitor).toHaveURL(new RegExp(`/explore\\?q=${word}$`))
  await expect(visitor.getByPlaceholder('Search public notes')).toHaveValue(word)

  // Opened by its link, a note has only Explore to lead back to.
  await visitor.goto(`/explore/notes/${id}`)
  await visitor.getByRole('link', { name: 'Back' }).click()
  await expect(visitor).toHaveURL(/\/explore$/)

  await visitor.goto('/users/nobody')
  await expect(visitor.getByText('No such user')).toBeVisible()
  await visitor.context().close()
})

test('a user page shows each viewer what they may see', async ({ page, workspace, browser }) => {
  test.slow() // may wait for its turn to sign up
  const other = newAccount()
  const theirs = await browser.newContext({ locale: 'en-US' })
  await signUp(theirs.request, other)
  const them = await (await theirs.request.get('/api/v1/me')).json()
  expect((await page.request.post(`${workspace.api}/members`, { data: { email: other.email, role: 'user' } })).ok()).toBe(true)
  const asThem = new Workspace(theirs.request, workspace.id)
  const elsewhere = await Workspace.create(theirs.request, 'Their own')
  await asThem.createNote('Shared', 'For the team', 'workspace')
  await asThem.createNote('Secret', 'For nobody else', 'private')
  await elsewhere.createNote('Blog', 'For everyone', 'public')
  await elsewhere.createNote('Plans', 'For another team', 'workspace')
  await workspace.createNote('Mine', 'By the owner', 'workspace')

  await page.goto(workspace.path)
  await page.getByRole('link', { name: other.username }).click()
  await expect(page).toHaveURL(new RegExp(`/users/${them.id}$`))
  await expect(page.getByRole('definition')).toHaveText('2')
  await expect(page.getByText('For the team')).toBeVisible()
  await expect(page.getByText('For everyone')).toBeVisible()
  await expect(page.getByText('For nobody else')).toBeHidden()
  await expect(page.getByText('For another team')).toBeHidden()
  await expect(page.getByText('By the owner')).toBeHidden()

  // Editable in a shared workspace, read-only otherwise.
  await expect(page.getByTitle('Edit', { exact: true })).toHaveCount(1)
  await page.getByTitle('Open', { exact: true }).click()
  await expect(page).toHaveURL(/\/explore\/notes\//)
  await theirs.close()
})

test('my own page gathers every workspace and filters by visibility and archive', async ({ page, workspace, account }) => {
  const second = await Workspace.create(page.request, 'Second workspace')
  await workspace.createNote('One', 'Private one', 'private')
  await second.createNote('Two', 'Public two', 'public')
  const old = await second.createNote('Three', 'Archived three', 'private')
  expect((await page.request.patch(`${second.api}/notes/${old}/archive/true`)).ok()).toBe(true)

  await page.goto('/home')
  await page.getByRole('link', { name: 'My notes' }).click()
  await expect(page).toHaveURL(/\/users\/[^/]+$/)
  const url = page.url()
  await expect(page.getByRole('heading', { name: account.username })).toBeVisible()
  await expect(page.getByRole('definition')).toHaveText('2')
  await expect(page.getByText('Private one')).toBeVisible()
  await expect(page.getByText('Public two')).toBeVisible()
  await expect(page.getByText('Archived three')).toBeHidden()

  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByRole('button', { name: 'Public', exact: true }).click()
  await expect(page).toHaveURL(/visibility=public/)
  await expect(page.getByText('Private one')).toBeHidden()
  await expect(page.getByText('Public two')).toBeVisible()
  await page.getByRole('button', { name: 'Public', exact: true }).click()
  await page.getByRole('button', { name: 'Archived', exact: true }).click()
  await expect(page.getByText('Archived three')).toBeVisible()
  await expect(page.getByText('Public two')).toBeHidden()

  // The map takes the whole page, with the user floating over it.
  await page.goto(`${url}?view=map`)
  await expect(page.getByRole('heading', { name: account.username })).toBeVisible()
  await expect(page.getByText('2 notes', { exact: true })).toBeVisible()
  await expect(page.getByRole('definition')).toBeHidden()

  // A phone has no left column: the user and their activity are above the notes.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  await expect(page.getByRole('heading', { name: account.username })).toBeVisible()
  await expect(page.getByRole('definition')).toHaveText('2')
  await expect(page.getByText(/notes created in the last \d+ weeks/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
