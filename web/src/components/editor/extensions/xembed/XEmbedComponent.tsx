import { useTranslation } from "react-i18next"
import { NodeViewProps } from "@/components/noteeditor/nodeView"
import { XIcon } from "@/components/noteeditor/icons"
import PostEmbedComponent from "../shared/PostEmbedComponent"
import XPost from "./XPost"
import { xPostUrl } from "./xUrl"

const XEmbedComponent: React.FC<NodeViewProps> = (props) => {
  const { t } = useTranslation()
  return (
    <PostEmbedComponent
      {...props}
      site={t('editor.XEmbed')}
      icon={<XIcon />}
      exampleUrl="https://x.com/username/status/1234567890"
      postUrl={xPostUrl}
    >
      {url => <XPost url={url} />}
    </PostEmbedComponent>
  )
}

export default XEmbedComponent
