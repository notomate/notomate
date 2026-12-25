/** The video id in a full TikTok link; share links have none, see isShareLink. */
export function extractTiktokVideoId(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.hostname.includes('tiktok.com')) {
      const match = parsed.pathname.match(/\/video\/(\d+)/)
      return match?.[1] ?? null
    }
  } catch {
    // invalid URL
  }
  return null
}

export function isValidTiktokUrl(url: string): boolean {
  return extractTiktokVideoId(url) !== null
}
