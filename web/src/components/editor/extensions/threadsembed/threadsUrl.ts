/**
 * The post behind a full Threads link as a clean URL without tracking parameters,
 * or null if the link is not to a post. Share links have no post id, see isShareLink.
 */
export function threadsPostUrl(url: string): string | null {
  try {
    const { protocol, hostname, pathname } = new URL(url)
    if (!/^https?:$/.test(protocol) || !/^(www\.)?threads\.(com|net)$/.test(hostname)) return null
    const match = pathname.match(/^\/(@[^/]+)\/post\/([\w-]+)/)
    return match && `https://www.threads.com/${match[1]}/post/${match[2]}`
  } catch {
    return null
  }
}

export function isValidThreadsUrl(url: string): boolean {
  return threadsPostUrl(url) !== null
}
