import { expect, test, Workspace } from './fixtures'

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

test('the sidebar shows the current workspace when there are too many to fit', async ({ page, context, workspace }) => {
  let last = workspace
  for (let i = 0; i < 20; i++) last = await Workspace.create(context.request, `Workspace ${i}`)
  await page.setViewportSize({ width: 1280, height: 500 })

  const sidebar = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: 'Explore' }) })
  const explore = sidebar.getByRole('link', { name: 'Explore' })
  await page.goto('/explore')
  await expect(sidebar.getByRole('link')).toHaveCount(24)
  await expect(explore).toBeInViewport()

  await page.goto(last.path)
  await expect(sidebar.getByRole('link', { name: 'Workspace 19' })).toBeInViewport({ ratio: 1 })
  await expect(explore).not.toBeInViewport()
  // The part that doesn't fit scrolls inside the sidebar, never the page.
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(500)
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeInViewport({ ratio: 1 })
})
