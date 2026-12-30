import { useTranslation } from "react-i18next"
import { InstagramIcon } from "@/components/noteeditor/icons"
import ClickToLoad from "../shared/ClickToLoad"
import PostFrame from "../shared/PostFrame"
import { instagramPostUrl } from "./instagramUrl"

const readHeight = (data: unknown) => {
  const { type, details } = typeof data === 'string' ? JSON.parse(data) : data
  return type === 'MEASURE' ? details.height : undefined
}

/** An Instagram post, loaded on click. */
const InstagramPost: React.FC<{ url: string }> = ({ url }) => {
  const { t } = useTranslation()
  const postUrl = instagramPostUrl(url)
  if (!postUrl) return null
  const site = t('editor.InstagramEmbed')
  return (
    <div className="max-w-[540px]">
      <ClickToLoad site={site} icon={<InstagramIcon />} url={postUrl}>
        <PostFrame src={`${postUrl}embed/captioned/`} site={site} icon={<InstagramIcon />} readHeight={readHeight} />
      </ClickToLoad>
    </div>
  )
}

export default InstagramPost
