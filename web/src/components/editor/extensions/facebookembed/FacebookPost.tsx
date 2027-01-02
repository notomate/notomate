import { useTranslation } from "react-i18next"
import { FacebookIcon } from "@/components/noteeditor/icons"
import EmbedGate from "../shared/EmbedGate"
import PostFrame from "../shared/PostFrame"
import { facebookPostUrl } from "./facebookUrl"

// The embed page sends messages like "type=resize&width=500&height=298".
const readHeight = (data: unknown) => Number(new URLSearchParams(String(data)).get('height'))

/** The page that shows a post; it is the same for photos, videos and reels. */
const embedUrl = (postUrl: string) => `https://www.facebook.com/plugins/post.php?${new URLSearchParams({
  href: postUrl,
  show_text: 'true',
  // Without these two, which Facebook's own script sends, the page does not report its height.
  sdk: 'joey',
  channel: `https://staticxx.facebook.com/x/connect/xd_arbiter/#${new URLSearchParams({ origin: location.origin, relation: 'parent.parent' })}`,
})}`

/** A Facebook post, photo or video. */
const FacebookPost: React.FC<{ url: string }> = ({ url }) => {
  const { t } = useTranslation()
  const postUrl = facebookPostUrl(url)
  if (!postUrl) return null
  const site = t('editor.FacebookEmbed')
  return (
    <div className="max-w-[550px]">
      <EmbedGate site={site} icon={<FacebookIcon />} url={postUrl}>
        <PostFrame src={embedUrl(postUrl)} site={site} icon={<FacebookIcon />} readHeight={readHeight} />
      </EmbedGate>
    </div>
  )
}

export default FacebookPost
