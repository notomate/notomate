import { useTranslation } from "react-i18next"
import { NodeViewProps } from "@/components/noteeditor/nodeView"
import { FacebookIcon } from "@/components/noteeditor/icons"
import PostEmbedComponent from "../shared/PostEmbedComponent"
import FacebookPost from "./FacebookPost"
import { facebookPostUrl } from "./facebookUrl"

const FacebookEmbedComponent: React.FC<NodeViewProps> = (props) => {
  const { t } = useTranslation()
  return (
    <PostEmbedComponent
      {...props}
      site={t('editor.FacebookEmbed')}
      icon={<FacebookIcon />}
      exampleUrl="https://www.facebook.com/username/posts/1234567890"
      shareSite="facebook"
      postUrl={facebookPostUrl}
    >
      {url => <FacebookPost url={url} />}
    </PostEmbedComponent>
  )
}

export default FacebookEmbedComponent
