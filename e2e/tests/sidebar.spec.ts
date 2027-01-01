import { expect, test } from './fixtures'

test('the sidebar can be hidden on a large screen and stays hidden', async ({ page, workspace }) => {
  await page.goto(workspace.path)
  const home = page.getByRole('link', { name: 'Home' })
  await expect(home).toBeVisible()

  await page.getByRole('button', { name: 'Hide Sidebar' }).click()
  await expect(home).toBeHidden()
  await page.reload()
  const show = page.getByRole('button', { name: 'Show Sidebar' })
  await expect(show).toBeVisible()
  await expect(home).toBeHidden()

  // On a small screen the sidebar is a drawer, which still shows everything.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(show).toBeHidden()
  await page.getByRole('button', { name: 'open sidebar' }).click()
  await expect(home).toBeInViewport()
  await page.getByRole('button', { name: 'close sidebar' }).click()

  await page.setViewportSize({ width: 1280, height: 720 })
  await show.click()
  await expect(home).toBeVisible()
})
