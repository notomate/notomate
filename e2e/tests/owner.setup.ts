import { expect, test } from '@playwright/test'
import { OWNER } from './fixtures'

// The first account of an instance is its owner.
test('create the instance owner', async ({ request }) => {
  const res = await request.post('/api/v1/signup', { data: OWNER })
  expect(res.status()).toBe(201)
  const me = await (await request.get('/api/v1/me')).json()
  expect(me.role).toBe('owner')
})
