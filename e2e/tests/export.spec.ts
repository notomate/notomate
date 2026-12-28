import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'

test('the workspace downloads as a zip of Markdown files', async ({ page, workspace }) => {
  await workspace.createNote('Packing list', '- socks\n- passport')
  await page.goto(`${workspace.path}/settings`)
  const downloading = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^Test workspace .*\.zip$/)

  const zip = await readFile(await download.path())
  expect(zip.subarray(0, 2).toString()).toBe('PK')
  expect(zip.includes('notes/Packing list.md')).toBe(true)
})
