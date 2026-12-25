/** The post behind an Instagram link as a clean URL without tracking parameters, or null if the link is not to a post or reel. */
export function instagramPostUrl(url: string): string | null {
  try {
    const { protocol, hostname, pathname } = new URL(url)
    if (!/^https?:$/.test(protocol) || !/^((www|m)\.)?instagram\.com$/.test(hostname)) return null
    // Links copied from a profile carry the username first: /user/reel/abc/
    // In /share/reel/abc/ the code is not the post's id, so it cannot be embedded.
    const match = pathname.match(/^(?:\/(?!share\/)[\w.]+)?\/(p|reels?|tv)\/([\w-]+)\/?$/)
    return match && `https://www.instagram.com/${match[1] === 'reels' ? 'reel' : match[1]}/${match[2]}/`
  } catch {
    return null
  }
}
