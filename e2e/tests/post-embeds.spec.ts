import { expect, test } from './fixtures'

// The sites themselves are replaced: these pages report a height as the real ones do.
const reply = (script: string) => ({ contentType: 'text/html', body: `<script>${script}</script>` })

test('pasted Facebook and X links become posts as tall as their pages say', async ({ page, workspace }) => {
  await page.route('https://www.facebook.com/plugins/post.php**', (route) =>
    route.fulfill(reply(`parent.postMessage('type=resize&width=500&height=298', '*')`)))
  await page.route('https://platform.twitter.com/embed/Tweet.html**', (route) => {
    const gone = new URL(route.request().url()).searchParams.get('id') === '404'
    return route.fulfill(reply(`parent.postMessage({ 'twttr.embed': ${gone
      ? `{ method: 'twttr.private.no_results', params: [{}] }`
      : `{ method: 'twttr.private.resize', params: [{ height: 225 }] }`} }, '*')`))
  })
  const paste = async (text: string) => {
    await page.evaluate((text) => {
      const data = new DataTransfer()
      data.setData('text/plain', text)
      document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }, text)
  }

  for (const [link, title, src, height] of [
    ['https://m.facebook.com/ann/posts/pfbid0Xy?rdid=track', 'Facebook', /href=https%3A%2F%2Fwww\.facebook\.com%2Fann%2Fposts%2Fpfbid0Xy&/, 298],
    ['https://twitter.com/ann/status/20?s=20', 'X', /\?id=20&theme=light/, 225],
  ] as const) {
    const id = await workspace.createNote(title)
    await page.goto(`${workspace.path}/notes/${id}`)
    await page.getByRole('main').locator('[contenteditable=true]').last().click()
    await paste(link)
    const frame = page.locator(`iframe[title="${title}"]`)
    await expect(frame).toHaveAttribute('src', src)
    await expect(frame).toHaveCSS('height', `${height}px`)
  }

  const id = await workspace.createNote('Gone')
  await page.goto(`${workspace.path}/notes/${id}`)
  await page.getByRole('main').locator('[contenteditable=true]').last().click()
  await paste('https://x.com/ann/status/404')
  await expect(page.getByRole('link', { name: 'x.com/ann/status/404' })).toBeVisible()
  await expect(page.locator('iframe[title="X"]')).toHaveCount(0)
})
