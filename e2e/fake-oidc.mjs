// A tiny OpenID Connect server for the tests: it signs in whoever types an email.
import { createHash, createPublicKey, generateKeyPairSync, randomUUID, sign } from 'node:crypto'
import { createServer } from 'node:http'

const issuer = process.env.ISSUER
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const codes = new Map()
const b64 = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

createServer(async (req, res) => {
  const url = new URL(req.url, issuer)
  const json = (value, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(value))
  }
  switch (url.pathname) {
    case '/.well-known/openid-configuration':
      return json({
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/keys`,
        id_token_signing_alg_values_supported: ['RS256'],
      })
    case '/keys':
      return json({ keys: [{ ...createPublicKey(privateKey).export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] })
    case '/authorize': {
      const q = url.searchParams
      const email = q.get('email')
      const back = new URL(q.get('redirect_uri'))
      back.searchParams.set('state', q.get('state'))
      if (email) {
        const code = randomUUID()
        codes.set(code, { email, nonce: q.get('nonce'), challenge: q.get('code_challenge'), aud: q.get('client_id') })
        back.searchParams.set('code', code)
        res.writeHead(302, { Location: back.href })
        return res.end()
      }
      back.searchParams.set('error', 'access_denied')
      const fields = [...q].map(([k, v]) => `<input type="hidden" name="${k}" value="${v.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">`)
      res.writeHead(200, { 'Content-Type': 'text/html' })
      return res.end(`<form>${fields.join('')}<label>Email <input name="email"></label><button>Allow</button></form><a href="${back.href.replaceAll('&', '&amp;')}">Deny</a>`)
    }
    case '/token': {
      let body = ''
      for await (const chunk of req) body += chunk
      const form = new URLSearchParams(body)
      const grant = codes.get(form.get('code'))
      codes.delete(form.get('code'))
      if (!grant || createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url') !== grant.challenge) {
        return json({ error: 'invalid_grant' }, 400)
      }
      const claims = { iss: issuer, aud: grant.aud, sub: `sub-${grant.email}`, email: grant.email, nonce: grant.nonce, exp: Math.floor(Date.now() / 1000) + 60 }
      const unsigned = `${b64({ alg: 'RS256', kid: 'k' })}.${b64(claims)}`
      const signature = sign('sha256', Buffer.from(unsigned), privateKey).toString('base64url')
      return json({ access_token: 'unused', token_type: 'Bearer', id_token: `${unsigned}.${signature}` })
    }
    default:
      return json({}, 404)
  }
}).listen(Number(new URL(issuer).port), '127.0.0.1')
