/** The post behind an X (Twitter) link as a clean URL without tracking parameters, or null if the link is not to a post. */
export function xPostUrl(url: string): string | null {
  try {
    const { protocol, hostname, pathname } = new URL(url)
    if (!/^https?:$/.test(protocol) || !/^((www|m|mobile)\.)?(x|twitter)\.com$/.test(hostname)) return null
    // Links without the author: /i/status/123 and /i/web/status/123
    const match = pathname.match(/^\/(?:i\/web|(\w+))\/status(?:es)?\/(\d+)(?:\/|$)/)
    return match && `https://x.com/${match[1] ?? 'i'}/status/${match[2]}`
  } catch {
    return null
  }
}
