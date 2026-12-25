/** The post id in a full Threads link; share links have none, see isShareLink. */
export function extractThreadsPostId(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.hostname.includes('threads.com') || parsed.hostname.includes('threads.net')) {
      const match = parsed.pathname.match(/\/post\/([^/?#]+)/)
      return match?.[1] ?? null
    }
  } catch {
    // invalid URL
  }
  return null
}

export function isValidThreadsUrl(url: string): boolean {
  return extractThreadsPostId(url) !== null
}
