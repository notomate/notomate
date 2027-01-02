import { expect, test } from './fixtures'

test('clicking a note\'s dot on the calendar lists only that note', async ({ page, workspace }) => {
  await workspace.createNote('Alpha', 'First body')
  await workspace.createNote('Beta', 'Second body')

  await page.goto(`${workspace.path}/notes`)
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  const first = page.getByText('First body')
  const second = page.getByText('Second body')
  await expect(first).toBeVisible()
  await expect(second).toBeVisible()

  const alpha = page.getByRole('button', { name: 'Alpha', exact: true })
  await alpha.click()
  await expect(alpha).toHaveAttribute('aria-pressed', 'true')
  await expect(first).toBeVisible()
  await expect(second).toBeHidden()

  // Another dot takes its place, and a second click brings every note back.
  const beta = page.getByRole('button', { name: 'Beta', exact: true })
  await beta.click()
  await expect(second).toBeVisible()
  await expect(first).toBeHidden()
  await beta.click()
  await expect(first).toBeVisible()
  await expect(second).toBeVisible()

  await page.getByRole('button', { name: 'Day', exact: true }).click()
  await page.getByRole('button', { name: /^\d\d:\d\d Alpha$/ }).click()
  await expect(second).toBeHidden()
  await page.getByRole('button', { name: 'Show the whole day' }).click()
  await expect(second).toBeVisible()
})
