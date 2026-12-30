import { useTranslation } from "react-i18next"
import { ThreadsIcon } from "@/components/noteeditor/icons"
import ClickToLoad from "../shared/ClickToLoad"
import PostFrame from "../shared/PostFrame"
import { threadsPostUrl } from "./threadsUrl"

// The embed page sends nothing but its height, as a bare number.
const readHeight = (data: unknown) => Number(data)

/** A Threads post, loaded on click. */
const ThreadsPost: React.FC<{ url: string }> = ({ url }) => {
  const { t } = useTranslation()
  const postUrl = threadsPostUrl(url)
  if (!postUrl) return null
  const site = t('editor.ThreadsEmbed')
  return (
    <div className="max-w-[650px]">
      <ClickToLoad site={site} icon={<ThreadsIcon />} url={postUrl}>
        <PostFrame src={`${postUrl}/embed/`} site={site} icon={<ThreadsIcon />} readHeight={readHeight} />
      </ClickToLoad>
    </div>
  )
}

export default ThreadsPost
