import { expect, test } from './fixtures'

test('a new note keeps what was typed after a reload, and search finds it', async ({ page, workspace }) => {
  await page.goto(workspace.path)
  await page.getByRole('button', { name: 'New Note' }).first().click()
  await expect(page).toHaveURL(/\/notes\/[^/]+$/)

  const title = page.locator('[data-placeholder="New page"]')
  await title.fill('Tomato plan')
  const editor = page.getByRole('main').locator('[contenteditable=true]').first()
  await editor.click()
  await page.keyboard.type('Water them every zucchini morning')
  // Collab saves a moment after the last change.
  await expect.poll(async () => {
    const id = page.url().split('/').pop()
    const note = await (await page.request.get(`${workspace.api}/notes/${id}`)).json()
    return `${note.title} ${note.content}`
  }, { timeout: 15_000 }).toMatch(/Tomato plan.*zucchini morning/s)

  await page.reload()
  await expect(title).toHaveText('Tomato plan')
  await expect(page.getByText('Water them every zucchini morning')).toBeVisible()

  // The indexer picks the note up within seconds.
  await expect.poll(async () => {
    const found = await page.request.get(`${workspace.api}/search?query=zucchini`)
    return found.ok() && (await found.text()).includes('Tomato plan')
  }, { timeout: 15_000 }).toBe(true)
  await page.goto(`${workspace.path}?q=zucchini`)
  await expect(page.getByText('Water them every zucchini morning')).toBeVisible()
})

test('two people see each other type', async ({ page, browser, workspace }) => {
  const id = await workspace.createNote('Shared page', 'First line')
  await page.goto(`${workspace.path}/notes/${id}`)
  await expect(page.getByText('First line')).toBeVisible()

  const second = await browser.newContext({ storageState: await page.context().storageState() })
  const other = await second.newPage()
  await other.goto(page.url())
  await other.getByText('First line').click()
  await other.keyboard.press('End')
  await other.keyboard.type(' and more')
  await expect(page.getByText('First line and more')).toBeVisible()
  await second.close()
})

test('only a public note opens without an account', async ({ page, browser, workspace }) => {
  const id = await workspace.createNote('Open letter', 'Hello, world')
  const guestContext = await browser.newContext()
  const guest = await guestContext.newPage()
  await guest.goto(`/explore/notes/${id}`)
  await expect(guest.getByText('Hello, world').first()).toBeHidden()

  await page.goto(`${workspace.path}/notes/${id}`)
  await page.getByRole('button', { name: 'More actions' }).click()
  const shared = page.waitForResponse((r) => r.url().endsWith('/visibility/public'))
  await page.getByRole('button', { name: 'Make Public' }).click()
  await shared

  await guest.reload()
  await expect(guest.getByText('Hello, world').first()).toBeVisible()
  await guestContext.close()
})
