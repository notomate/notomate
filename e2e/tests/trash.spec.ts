import { expect, test } from './fixtures'

test('a deleted note can be restored from the trash', async ({ page, workspace }) => {
  page.on('dialog', (dialog) => dialog.accept())
  const id = await workspace.createNote('Old recipe', 'Two eggs and flour')

  await page.goto(`${workspace.path}/notes/${id}`)
  await page.getByRole('button', { name: 'More actions' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('Note moved to the trash')).toBeVisible()
  await expect(page.getByText('Two eggs and flour')).toBeHidden()

  await page.getByRole('link', { name: 'Trash' }).first().click()
  await expect(page.getByText('Two eggs and flour')).toBeVisible()
  await page.getByRole('button', { name: 'Restore' }).click()
  await expect(page.getByText('The trash is empty')).toBeVisible()

  await page.goto(`${workspace.path}/notes/${id}`)
  await expect(page.getByText('Two eggs and flour')).toBeVisible()
})

test('deleting from the trash is for good', async ({ page, workspace }) => {
  page.on('dialog', (dialog) => dialog.accept())
  const id = await workspace.createNote('Draft', 'Never mind')
  await page.request.delete(`${workspace.api}/notes/${id}`)

  await page.goto(`${workspace.path}/trash`)
  await page.getByRole('button', { name: 'Delete forever' }).click()
  await expect(page.getByText('The trash is empty')).toBeVisible()
  expect((await page.request.post(`${workspace.api}/trash/${id}/restore`)).status()).toBe(404)
})

test('the trash shows notes as cards, with their formatting', async ({ page, workspace, account }) => {
  const id = await workspace.createNote('Groceries', '## To buy\n\n- Milk')
  await page.request.delete(`${workspace.api}/notes/${id}`)

  await page.goto(`${workspace.path}/trash`)
  await expect(page.getByRole('heading', { name: 'To buy' })).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Milk' })).toBeVisible()
  await expect(page.locator('.note-renderer').locator('../..').getByText(account.username)).toBeVisible()
  await expect(page.getByText(/^Deleted /)).toBeVisible()
})
