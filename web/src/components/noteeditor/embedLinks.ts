import i18n from 'i18next'
import { isShareLink, resolveShareLink } from '@/api/shareLink'
import { defaultWikipediaLanguage, getWikipediaArticle, WIKIPEDIA_LANGUAGES } from '@/api/wikipedia'
import { facebookPostUrl } from '@/components/editor/extensions/facebookembed/facebookUrl'
import { instagramPostUrl } from '@/components/editor/extensions/instagramembed/instagramUrl'
import { isValidThreadsUrl } from '@/components/editor/extensions/threadsembed/threadsUrl'
import { isValidTiktokUrl } from '@/components/editor/extensions/tiktokembed/tiktokUrl'
import { xPostUrl } from '@/components/editor/extensions/xembed/xUrl'
import { extractYoutubeId } from '@/components/editor/extensions/youtubeembed/youtubeUrl'

/** An embed block for a link: its type and attributes. */
export interface LinkEmbed {
  type: string
  props: Record<string, unknown>
}

/** Whether the text is a web link and nothing else. */
const isLink = (text: string) => /^https?:\/\/\S+$/i.test(text)

/** The edition and title of a Wikipedia article link, or null. */
function wikipediaArticle({ hostname, pathname }: URL): { lang: string; title: string } | null {
  const host = hostname.match(/^([a-z]+)(?:\.m)?\.wikipedia\.org$/)
  const path = pathname.match(/^\/(wiki|zh(?:-[a-z]+)?)\/(.+)$/)
  if (!host || !path) return null
  let lang = host[1]
  if (lang === 'zh') {
    if (/^zh-(cn|sg|my|hans)$/.test(path[1])) lang = 'zh-cn'
    else if (/^zh-(tw|hk|mo|hant)$/.test(path[1])) lang = 'zh-tw'
    // No script in the link: use the reader's.
    else lang = defaultWikipediaLanguage(i18n.language).startsWith('zh') ? defaultWikipediaLanguage(i18n.language) : 'zh-tw'
  }
  if (!WIKIPEDIA_LANGUAGES.some((l) => l.code === lang)) return null
  try {
    return { lang, title: decodeURIComponent(path[2]).replace(/_/g, ' ') }
  } catch {
    return null
  }
}

/** The embed for a link that already names its post or video. */
function directEmbed(link: string, { hostname }: URL): LinkEmbed | null {
  if (/^((www|m|music)\.)?youtube\.com$|^youtu\.be$/.test(hostname) && extractYoutubeId(link)) {
    return { type: 'youtubeEmbed', props: { url: link } }
  }
  if (/^(www\.)?threads\.(com|net)$/.test(hostname) && isValidThreadsUrl(link)) {
    return { type: 'threadsEmbed', props: { url: link } }
  }
  if (/^((www|m)\.)?tiktok\.com$/.test(hostname) && isValidTiktokUrl(link)) {
    return { type: 'tiktokEmbed', props: { url: link } }
  }
  const instagram = instagramPostUrl(link)
  if (instagram) return { type: 'instagramEmbed', props: { url: instagram } }
  const facebook = facebookPostUrl(link)
  if (facebook) return { type: 'facebookEmbed', props: { url: facebook } }
  const x = xPostUrl(link)
  return x ? { type: 'xEmbed', props: { url: x } } : null
}

/**
 * The embed block for text that is just a supported link, or null. It is a promise when
 * the link has to be looked up first (share links, Wikipedia); that rejects when nothing
 * can be embedded after all.
 */
export function embedFromLink(text: string): LinkEmbed | Promise<LinkEmbed> | null {
  if (!isLink(text)) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }

  const direct = directEmbed(text, url)
  if (direct) return direct

  if ((['threads', 'tiktok', 'instagram', 'facebook'] as const).some((site) => isShareLink(site, text))) {
    return resolveShareLink(text).then((resolved) => {
      const embed = directEmbed(resolved, new URL(resolved))
      if (!embed) throw new Error(`Not a post: ${resolved}`)
      return embed
    })
  }

  const wiki = wikipediaArticle(url)
  if (wiki) {
    return getWikipediaArticle(wiki.lang, wiki.title).then((article) => ({
      type: 'wikipediaNode',
      props: { lang: wiki.lang, query: wiki.title, article, fetchedAt: new Date().toISOString() },
    }))
  }
  return null
}
