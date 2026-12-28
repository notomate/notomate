import { createHmac } from 'node:crypto'

/** The secret shared with the api; exits when it is missing or the public default of older versions. */
function readAppSecret() {
  const secret = process.env.APP_SECRET
  if (!secret || secret === 'default_secret') {
    console.error('APP_SECRET is not set, or is the public default: set it to the same long random string as the api')
    process.exit(1)
  }
  return secret
}

export const APP_SECRET = readAppSecret()

/** Proves to the api's gRPC service that the caller is one of ours (api/internal/grpc/internal_auth.go). */
export const INTERNAL_TOKEN = createHmac('sha256', APP_SECRET).update('internal-grpc').digest('hex')
