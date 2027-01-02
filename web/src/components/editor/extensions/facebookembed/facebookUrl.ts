/**
 * The post, photo or video behind a Facebook link as a clean URL without tracking
 * parameters, or null if the link is to something else. Share links do not name
 * their post, see isShareLink.
 */
export function facebookPostUrl(url: string): string | null {
  try {
    const { protocol, hostname, pathname, searchParams } = new URL(url)
    if (!/^https?:$/.test(protocol) || !/^((www|m|web|mbasic)\.)?facebook\.com$/.test(hostname)) return null
    const path = pathname.replace(/\/$/, '')
    const withParams = (...names: string[]) => {
      const values = names.map(name => searchParams.get(name))
      return values.every(value => value && /^\w+$/.test(value))
        ? `https://www.facebook.com${path}?${names.map((name, i) => `${name}=${values[i]}`).join('&')}`
        : null
    }
    if (/^\/(permalink|story)\.php$/.test(path)) return withParams('story_fbid', 'id')
    if (/^\/photo(\.php)?$/.test(path)) return withParams('fbid')
    if (/^\/watch(\/live)?$/.test(path)) return withParams('v')
    // The text of the post can stand before its id: /user/posts/some-text/123
    return /^\/(reel\/\d+|(?!share\/)[^/]+\/(posts|videos|photos)(\/[^/]+)*\/\w+)$/.test(path)
      ? `https://www.facebook.com${path}`
      : null
  } catch {
    return null
  }
}
