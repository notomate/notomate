import type { BrowserContext, Page } from '@playwright/test'
import { expect, test, Workspace } from './fixtures'

interface BoardObject { id: string; type: string; data: Record<string, unknown> }

/** Opens a board at 100% with nothing panned, holding objects as an older version saved them. */
const openBoard = async (page: Page, workspace: Workspace, canvas: Record<string, unknown> = {}) => {
  const res = await page.request.post(`${workspace.api}/views`, {
    data: { name: 'Board', type: 'whiteboard', data: JSON.stringify(canvas) },
  })
  expect(res.ok()).toBe(true)
  const { id } = await res.json() as { id: string }
  await page.addInitScript(key => {
    localStorage.setItem(key, localStorage.getItem(key) ?? '{"x":0,"y":0,"zoom":1}')
  }, `whiteboard-viewport:${id}`)
  await gotoBoard(page, workspace, id)
  return id
}

const gotoBoard = async (page: Page, workspace: Workspace, id: string) => {
  await page.goto(`${workspace.path}/whiteboard/${id}`)
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible()
}

const objects = (page: Page) => page.locator('[data-object-id]')

/** The board's top-left corner on the page. */
const origin = async (page: Page) => (await page.getByTestId('whiteboard-surface').boundingBox())!

const drag = async (page: Page, from: [number, number], to: [number, number], keys: string[] = []) => {
  const o = await origin(page)
  await page.mouse.move(o.x + from[0], o.y + from[1])
  for (const k of keys) await page.keyboard.down(k)
  await page.mouse.down()
  await page.mouse.move(o.x + (from[0] + to[0]) / 2, o.y + (from[1] + to[1]) / 2, { steps: 4 })
  await page.mouse.move(o.x + to[0], o.y + to[1], { steps: 4 })
  await page.mouse.up()
  for (const k of keys) await page.keyboard.up(k)
}

const click = async (page: Page, x: number, y: number, options: Parameters<Page['mouse']['click']>[2] = {}) => {
  const o = await origin(page)
  await page.mouse.click(o.x + x, o.y + y, options)
}

/** What copying the whole board puts on the clipboard: every object, bottom first. */
const read = async (page: Page): Promise<BoardObject[]> => {
  await page.keyboard.press('Control+a')
  const text = await page.evaluate(() => {
    const data = new DataTransfer()
    document.body.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }))
    return data.getData('text/plain')
  })
  await page.keyboard.press('Escape')
  return text ? JSON.parse(text).objects : []
}

const box = (o: BoardObject) => {
  const { position, dimensions } = o.data as { position: { x: number; y: number }; dimensions: { width: number; height: number } }
  return [position.x, position.y, dimensions.width, dimensions.height].map(Math.round)
}

const rect = (x: number, y: number, w: number, h: number, more = {}) =>
  ({ type: 'rectangle', position: { x, y }, dimensions: { width: w, height: h }, color: '#1e1e1e', strokeWidth: 2, ...more })
const shape = (id: string, data: object) => ({ [id]: { id, type: 'shape', data } })

test('draws shapes, moves and undoes them', async ({ page, workspace }) => {
  const id = await openBoard(page, workspace)
  await page.keyboard.press('r')
  await drag(page, [300, 200], [420, 280])
  await page.keyboard.press('d')
  // Drawn towards the top left, and a square with Shift
  await drag(page, [700, 400], [600, 340], ['Shift'])
  await expect(objects(page)).toHaveCount(2)
  let [first, second] = await read(page)
  expect(box(first)).toEqual([300, 200, 120, 80])
  expect(second.data.type).toBe('diamond')
  expect(box(second)).toEqual([600, 300, 100, 100])

  // Ctrl: without lining up
  await drag(page, [301, 240], [351, 290], ['Control'])
  ;[first] = await read(page)
  expect(box(first)).toEqual([350, 250, 120, 80])
  await page.keyboard.press('Control+z')
  ;[first] = await read(page)
  expect(box(first)).toEqual([300, 200, 120, 80])

  // Still there after everyone left and the board was loaded again
  await page.keyboard.press('Control+Shift+z')
  await page.waitForTimeout(3000)
  await gotoBoard(page, workspace, id)
  await expect(objects(page)).toHaveCount(2)
  ;[first, second] = await read(page)
  expect(box(first)).toEqual([350, 250, 120, 80])
})

test('opens boards from before, whatever way their shapes were drawn', async ({ page, workspace }) => {
  await openBoard(page, workspace, {
    ...shape('up', rect(400, 300, -100, -80, { filled: true })),
    ...shape('round', { type: 'circle', position: { x: 600, y: 300 }, dimensions: { width: 30, height: 40 }, color: '#e03131', strokeWidth: 2 }),
    old: { id: 'old', type: 'stroke', data: { points: [{ x: 300, y: 450 }, { x: 350, y: 470 }, { x: 420, y: 440 }], color: '#1971c2', width: 4 } },
  })
  await expect(objects(page)).toHaveCount(3)
  await click(page, 350, 260)
  await expect(page.getByText('1 selected')).toBeVisible()
  await page.keyboard.press('Escape')
  // The circle's outline: 50 around its centre
  await drag(page, [650, 300], [700, 300], ['Control'])
  const round = (await read(page)).find(o => o.id === 'round')!
  expect(round.data.position).toEqual({ x: 650, y: 300 })
})

test('resizes, rotates and keeps arrows attached', async ({ page, workspace }) => {
  await openBoard(page, workspace, { ...shape('a', rect(300, 200, 100, 80, { filled: true })), ...shape('b', rect(600, 400, 100, 80, { filled: true })) })
  await page.keyboard.press('a')
  await drag(page, [400, 240], [600, 440])
  let edge = (await read(page)).find(o => o.type === 'whiteboard_edge')!
  expect([edge.data.startObjectId, edge.data.endObjectId]).toEqual(['a', 'b'])

  await click(page, 650, 440)
  // The corner handle sits a little outside the shape
  await drag(page, [705, 485], [805, 525])
  const all = await read(page)
  expect(box(all.find(o => o.id === 'b')!)).toEqual([600, 400, 200, 120])
  edge = all.find(o => o.type === 'whiteboard_edge')!
  expect(edge.data.endPoint).toEqual({ x: 600, y: 460 })

  // A quarter turn puts the attached left side on top
  await click(page, 700, 460)
  await drag(page, [700, 361], [850, 460])
  const turned = await read(page)
  expect(turned.find(o => o.id === 'b')!.data.angle).toBeCloseTo(Math.PI / 2, 3)
  const end = turned.find(o => o.type === 'whiteboard_edge')!.data.endPoint as { x: number; y: number }
  expect([Math.round(end.x), Math.round(end.y)]).toEqual([700, 360])

  // Deleting an end lets the arrow go
  await click(page, 350, 240)
  await page.keyboard.press('Delete')
  edge = (await read(page)).find(o => o.type === 'whiteboard_edge')!
  expect([edge.data.startObjectId, edge.data.endObjectId]).toEqual([null, 'b'])
})

test('selects, copies, stacks and aligns', async ({ page, workspace }) => {
  await openBoard(page, workspace, {
    ...shape('a', rect(300, 200, 100, 80, { filled: true, fillColor: '#ffc9c9' })),
    ...shape('b', rect(340, 240, 100, 80, { filled: true, fillColor: '#a5d8ff' })),
  })
  // Both overlap at 370, 260: the upper one is picked, until it is sent back
  await click(page, 370, 260)
  await page.keyboard.press('Control+BracketLeft')
  expect((await read(page)).map(o => o.id)).toEqual(['b', 'a'])

  await drag(page, [280, 180], [480, 360])
  await expect(page.getByText('2 selected')).toBeVisible()
  await page.getByRole('button', { name: 'Align left' }).click()
  expect((await read(page)).map(o => box(o)[0])).toEqual([300, 300])

  await page.keyboard.press('Control+a')
  await page.keyboard.press('Control+d')
  await expect(objects(page)).toHaveCount(4)
  await page.keyboard.press('Delete')
  await expect(objects(page)).toHaveCount(2)

  // Alt-drag leaves the original where it is
  await drag(page, [310, 210], [610, 210], ['Alt'])
  await expect(objects(page)).toHaveCount(3)
})

test('pastes text, and only its own pictures', async ({ page, workspace }) => {
  await openBoard(page, workspace)
  const paste = (text: string) => page.evaluate(t => {
    const data = new DataTransfer()
    data.setData('text/plain', t)
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, text)
  await paste('two\nlines')
  await expect(page.getByText('two\nlines')).toBeVisible()
  const image = (src: string) => ({ id: src, type: 'image', data: { src, position: { x: 0, y: 0 }, dimensions: { width: 9, height: 9 } } })
  await paste(JSON.stringify({ kind: 'notomate/whiteboard', objects: [image('https://example.com/x.png'), image('/api/v1/x.png'), { id: 'x', type: 'shape', data: {} }] }))
  await expect(objects(page)).toHaveCount(2)
  await expect(page.locator('[data-object-id] img')).toHaveAttribute('src', '/api/v1/x.png')
})

test('writes text in place', async ({ page, workspace }) => {
  await openBoard(page, workspace, shape('a', rect(300, 200, 200, 120)))
  await click(page, 400, 260, { clickCount: 2 })
  await page.keyboard.type('Label')
  await page.keyboard.press('Escape')
  await page.keyboard.press('t')
  await click(page, 700, 300)
  await page.keyboard.type('First')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Second')
  await click(page, 700, 500)
  const texts = (await read(page)).map(o => o.data.text)
  expect(texts).toEqual(['Label', 'First\nSecond'])
  // Nothing typed, nothing added
  await page.keyboard.press('t')
  await click(page, 300, 500)
  await page.keyboard.press('Escape')
  await expect(objects(page)).toHaveCount(2)
})

test('pans with the wheel, zooms with Ctrl, and exports', async ({ page, workspace }) => {
  await openBoard(page, workspace, shape('a', rect(300, 200, 200, 120, { roughness: 1, filled: true, fillColor: '#a5d8ff', fillStyle: 'hachure' })))
  const o = await origin(page)
  const at = async () => (await objects(page).first().boundingBox())!
  const before = await at()
  await page.mouse.move(o.x + 300, o.y + 200)
  await page.mouse.wheel(0, 100)
  await expect.poll(async () => Math.round((await at()).y - before.y)).toBe(-100)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -100)
  await page.keyboard.up('Control')
  await expect.poll(async () => (await at()).width).toBeGreaterThan(before.width)

  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const png = page.waitForEvent('download')
  await page.getByRole('menuitem', { name: 'Export as PNG' }).click()
  expect((await png).suggestedFilename()).toBe('Board.png')
})

test('shows what others do as it happens', async ({ page, workspace, browser, context }) => {
  const id = await openBoard(page, workspace)
  const other: BrowserContext = await browser.newContext({ storageState: await context.storageState() })
  const theirs = await other.newPage()
  await gotoBoard(theirs, workspace, id)
  await theirs.keyboard.press('r')
  await drag(theirs, [300, 200], [420, 280])
  await expect(objects(page)).toHaveCount(1)
  await expect(page.getByText(/^user-/)).toBeVisible()
  await other.close()
  await expect(page.getByText(/^user-/)).toBeHidden()
})
