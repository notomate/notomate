import type { Page } from '@playwright/test'
import { expect, test, Workspace } from './fixtures'

const createView = async (page: Page, workspace: Workspace, type: string, name: string) => {
  const res = await page.request.post(`${workspace.api}/views`, { data: { name, type, visibility: 'workspace' } })
  expect(res.ok()).toBe(true)
  return (await res.json() as { id: string }).id
}

/** A note holding one view. */
const createNoteWithView = async (page: Page, workspace: Workspace, title: string, viewType: string, viewId: string) => {
  const content = JSON.stringify({ type: 'doc', content: [{ type: 'viewNode', attrs: { viewId, viewType, name: '' } }] })
  const res = await page.request.post(`${workspace.api}/notes`, { data: { title, content, visibility: 'private' } })
  expect(res.ok()).toBe(true)
  return (await res.json() as { id: string }).id
}

const header = (page: Page) => page.locator('[data-section-header]')

test('a view opened from a note leads back to that note', async ({ page, workspace }) => {
  const viewId = await createView(page, workspace, 'calendar', 'Schedule')
  const slot = await page.request.post(`${workspace.api}/views/${viewId}/objects`, {
    data: { name: 'Kickoff', type: 'calendar_slot', data: JSON.stringify({ date: new Date().toLocaleDateString('en-CA') }) },
  })
  expect(slot.ok()).toBe(true)
  const noteId = await createNoteWithView(page, workspace, 'Trip plan', 'calendar', viewId)

  await page.goto(`${workspace.path}/notes/${noteId}`)
  await page.locator('.view-node').hover()
  await page.locator('.view-node').getByRole('button', { name: 'Open', exact: true }).click()
  await expect(header(page).getByRole('link')).toHaveText('Trip plan')

  // Also after opening an event of it, and a reload
  await page.getByText('Kickoff').last().click()
  await expect(page).toHaveURL(/\/slot\//)
  await page.reload()
  await header(page).getByRole('link', { name: 'Trip plan' }).click()
  await expect(page).toHaveURL(`${workspace.path}/notes/${noteId}`)
})

test('a view opened from elsewhere, or from a note that is gone, leads to the views', async ({ page, workspace }) => {
  const viewId = await createView(page, workspace, 'kanban', 'Board')
  const noteId = await createNoteWithView(page, workspace, 'Gone', 'kanban', viewId)
  await page.goto(`${workspace.path}/views`)
  await page.getByRole('link', { name: 'Board' }).click()
  await expect(header(page).getByRole('link')).toHaveText('Views')

  await page.goto(`${workspace.path}/notes/${noteId}`)
  await page.locator('.view-node').hover()
  await page.locator('.view-node').getByRole('button', { name: 'Open', exact: true }).click()
  await expect(header(page).getByRole('link')).toHaveText('Gone')
  // As good as deleted to the page
  await page.route(`**/notes/${noteId}`, (route) => route.request().resourceType() === 'document' ? route.continue() : route.fulfill({ status: 404, json: {} }))
  await page.reload()
  await expect(header(page).getByRole('link')).toHaveText('Views')
})
