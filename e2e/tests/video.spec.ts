import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, test } from './fixtures'

test('an uploaded video plays from its smaller copy', async ({ page, workspace, browser }) => {
  test.skip(spawnSync('ffmpeg', ['-version']).status !== 0, 'ffmpeg is not installed')
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'notomate-video-')), 'clip.mp4')
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:d=2', '-c:v', 'libx264', '-preset', 'ultrafast', '-qp', '5', '-pix_fmt', 'yuv420p', file])
  const original = readFileSync(file)

  const uploaded = await page.request.post(`${workspace.api}/files`, {
    multipart: { file: { name: 'clip.mp4', mimeType: 'video/mp4', buffer: original } },
  })
  const { filename } = await uploaded.json() as { filename: string }
  const src = `${workspace.api}/files/${filename}`
  await expect.poll(async () => (await (await page.request.get(`${src}/playback`)).json() as { compressed: boolean }).compressed, { timeout: 30_000 }).toBe(true)

  const copy = await page.request.get(`${src}?compressed=1`)
  expect((await copy.body()).length).toBeLessThan(original.length)
  // The original stays, and browsers can keep what they loaded of either.
  const kept = await page.request.get(src)
  expect((await kept.body()).equals(original)).toBe(true)
  expect(kept.headers().etag).toBeTruthy()
  expect(copy.headers().etag).not.toBe(kept.headers().etag)

  // Only members can read the file, copy included.
  const visitor = await browser.newContext()
  for (const url of [`${src}/playback`, `${src}?compressed=1`]) {
    expect((await visitor.request.get(`http://localhost:4173${url}`)).status()).toBe(404)
  }
  await visitor.close()

  const note = await page.request.post(`${workspace.api}/notes`, {
    data: { title: 'Holiday', visibility: 'private', content: JSON.stringify({ type: 'doc', content: [{ type: 'video', attrs: { src, name: 'clip.mp4' } }] }) },
  })
  const { id } = await note.json() as { id: string }
  await page.goto(`${workspace.path}/notes/${id}`)
  await expect(page.locator('video').first()).toHaveAttribute('src', `${src}?compressed=1`)
  await expect.poll(() => page.locator('video').first().evaluate((v: HTMLVideoElement) => v.networkState)).not.toBe(3)
})
