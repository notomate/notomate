import { readFile } from 'node:fs/promises'
import { expect, test, Workspace } from './fixtures'

test('an exported workspace can be imported into another one', async ({ page, workspace, context }) => {
  await workspace.createNote('Packing list', '- [x] socks\n- [ ] passport\n\n~~hat~~')
  await page.goto(`${workspace.path}/settings`)
  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download' }).click()
  const zip = await (await downloading).path()

  const other = await Workspace.create(context.request, 'Other workspace')
  await page.goto(`${other.path}/settings`)
  await page.locator('input[type=file]').setInputFiles({ name: 'export.zip', mimeType: 'application/zip', buffer: await readFile(zip) })
  await expect(page.getByText('Import finished. Notes: 1, files: 0, views: 0.')).toBeVisible()

  await page.getByRole('link', { name: 'View notes' }).click()
  await expect(page.getByText('passport')).toBeVisible()
  await page.getByRole('link', { name: 'Edit' }).click()
  await expect(page.getByText('Packing list')).toBeVisible()
  await expect(page.getByText('passport')).toBeVisible()
})

test('a Markdown file can be imported, and problems are shown', async ({ page, workspace }) => {
  await page.goto(`${workspace.path}/settings`)
  const file = page.locator('input[type=file]')
  await file.setInputFiles({ name: 'Trip.md', mimeType: 'text/markdown', buffer: Buffer.from('# Trip\n\nBy **train**\n\n![map](map.png)') })
  await expect(page.getByText('Import finished. Notes: 1, files: 0, views: 0.')).toBeVisible()
  await page.getByText('Not imported completely (1)').click()
  await expect(page.getByText('image not found: map.png')).toBeVisible()

  await file.setInputFiles({ name: 'broken.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') })
  await expect(page.getByText('This is not a readable zip file.')).toBeVisible()
})
