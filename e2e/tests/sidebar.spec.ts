import { expect, test } from './fixtures'

test('the sidebar starts as icons on a large screen and remembers being opened', async ({ page, workspace }) => {
  await page.goto(workspace.path)
  const sidebar = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'Explore' }) })
  const width = async () => (await sidebar.boundingBox())!.width
  const show = page.getByRole('button', { name: 'Show Sidebar' })
  const hide = page.getByRole('button', { name: 'Hide Sidebar' })
  await expect.poll(width).toBeLessThan(50)

  await show.click()
  await expect.poll(width).toBeGreaterThan(200)
  await page.reload()
  await expect(hide).toBeVisible()
  await expect.poll(width).toBeGreaterThan(200)
  await hide.click()
  await expect.poll(width).toBeLessThan(50)

  // Every function still works from its icon.
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page).toHaveURL(/\/home$/)
  await sidebar.getByRole('link', { name: 'Test workspace' }).click()
  await expect(page).toHaveURL(new RegExp(`${workspace.path}$`))
  await page.getByTitle('Toggle theme').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('link', { name: 'Settings', exact: true }).last().click()
  await expect(page).toHaveURL(/\/account\/account$/)

  // On a small screen the sidebar is a drawer, which still shows the labels.
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(show).toBeHidden()
  await page.getByRole('button', { name: 'open sidebar' }).click()
  await expect.poll(width).toBeGreaterThan(200)
  await page.getByRole('button', { name: 'close sidebar' }).click()

  // A new workspace needs room for its name, so the sidebar opens.
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('button', { name: 'New workspace' }).click()
  await expect.poll(width).toBeGreaterThan(200)
  await expect(page.getByPlaceholder('Workspace name')).toBeFocused()

  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-TW')
  await expect(page.getByRole('button', { name: '隱藏側邊欄' })).toBeVisible()
})
