import { useTranslation } from "react-i18next"
import { XIcon } from "@/components/noteeditor/icons"
import { useTheme } from "@/providers/Theme"
import EmbedGate from "../shared/EmbedGate"
import PostFrame from "../shared/PostFrame"
import { xPostUrl } from "./xUrl"

const readMessage = (data: unknown) =>
  (data as { 'twttr.embed'?: { method: string; params: { height: number }[] } })['twttr.embed']
const readHeight = (data: unknown) => {
  const message = readMessage(data)
  return message?.method === 'twttr.private.resize' ? message.params[0].height : undefined
}
const isMissing = (data: unknown) => readMessage(data)?.method === 'twttr.private.no_results'

/** An X (Twitter) post. */
const XPost: React.FC<{ url: string }> = ({ url }) => {
  const { t, i18n } = useTranslation()
  const theme = useTheme()?.theme ?? 'light'
  const postUrl = xPostUrl(url)
  if (!postUrl) return null
  const site = t('editor.XEmbed')
  const params = new URLSearchParams({
    id: postUrl.split('/').pop()!,
    theme,
    lang: i18n.language.toLowerCase(),
    dnt: 'true',
  })
  return (
    <div className="max-w-[550px]">
      <EmbedGate site={site} icon={<XIcon />} url={postUrl}>
        <PostFrame
          // Another theme is another page, which starts over.
          key={params.toString()}
          src={`https://platform.twitter.com/embed/Tweet.html?${params}`}
          site={site}
          icon={<XIcon />}
          readHeight={readHeight}
          isMissing={isMissing}
          url={postUrl}
          transparent
        />
      </EmbedGate>
    </div>
  )
}

export default XPost
