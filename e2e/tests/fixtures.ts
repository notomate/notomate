import { APIRequestContext, APIResponse, expect, Page, test as base } from '@playwright/test'

export interface Account {
  username: string
  email: string
  password: string
}

export const OWNER: Account = { username: 'owner', email: 'owner@example.com', password: 'owner-password' }

let accounts = 0
/** An account no other test uses. */
export const newAccount = (): Account => {
  const username = `user-${process.pid}-${Date.now()}-${accounts++}`
  return { username, email: `${username}@example.com`, password: 'first-password' }
}

const json = async (res: APIResponse) => {
  expect(res.ok(), `${res.url()}: ${res.status()}`).toBe(true)
  return await res.json() as { id: string }
}

export class Workspace {
  constructor(private request: APIRequestContext, readonly id: string) {}

  static async create(request: APIRequestContext, name = 'Test workspace') {
    return new Workspace(request, (await json(await request.post('/api/v1/workspaces', { data: { name } }))).id)
  }

  get path() {
    return `/workspaces/${this.id}`
  }

  get api() {
    return `/api/v1/workspaces/${this.id}`
  }

  /** Creates a note from markdown and returns its id. */
  async createNote(title: string, markdown = '', visibility = 'private'): Promise<string> {
    const note = await json(await this.request.post(`${this.api}/notes`, {
      headers: { 'X-Content-Format': 'markdown' },
      data: { title, content: markdown, visibility },
    }))
    return note.id
  }
}

export const signUp = async (request: APIRequestContext, account: Account) => {
  let res = await request.post('/api/v1/signup', { data: account })
  // All tests share an address, which gets 20 sign-ups and then one every 10 seconds.
  while (res.status() === 429) {
    await new Promise((resolve) => setTimeout(resolve, 2_000))
    res = await request.post('/api/v1/signup', { data: account })
  }
  await json(res)
}

/** Every test gets a new signed-in account with a workspace of its own. */
export const test = base.extend<{ account: Account; workspace: Workspace }>({
  account: [async ({ context }, use) => {
    const account = newAccount()
    await signUp(context.request, account)
    await use(account)
  }, { timeout: 180_000 }],
  workspace: async ({ context, account }, use) => {
    void account
    await use(await Workspace.create(context.request))
  },
})

export { expect }

export const signIn = async (page: Page, email: string, password: string) => {
  await page.goto('/signin')
  await fillSignIn(page, email, password)
}

export const fillSignIn = async (page: Page, email: string, password: string) => {
  await page.getByLabel('Email').fill(email)
  await page.locator('#password').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
