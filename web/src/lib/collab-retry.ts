import type { HocuspocusProvider } from '@hocuspocus/provider'

const RETRY_MS = 3000

/**
 * The collab server answers "unavailable" when it could not reach the API. The provider
 * treats that like a denied connection and stays idle, so reconnect here.
 */
export function retryWhenUnavailable(provider: HocuspocusProvider) {
  let timer: ReturnType<typeof setTimeout> | undefined
  provider.on('authenticationFailed', ({ reason }: { reason: string }) => {
    if (reason !== 'unavailable') return
    provider.disconnect()
    clearTimeout(timer)
    timer = setTimeout(() => provider.connect(), RETRY_MS)
  })
  provider.on('destroy', () => clearTimeout(timer))
}
