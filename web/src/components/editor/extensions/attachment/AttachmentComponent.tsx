import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { DownloadIcon, FolderOpen, Edit3, FileIcon } from "lucide-react"
import { useState } from "react"
import AllFilePickerDialog from "./AllFilePickerDialog"
import { FileInfo } from "@/api/file"
import { useDragMenu, NodeTouchMenu } from "@/components/editor/DragMenuContext"

const AttachmentComponent: React.FC<NodeViewProps> = ({ node, updateAttributes, extension, editor, selected, getPos }) => {
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const { src, name } = node.attrs
  const isEditable = editor.isEditable
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches

  const handleSelectExistingFile = (file: FileInfo) => {
    const workspaceId = extension.options?.workspaceId
    if (workspaceId) {
      updateAttributes({
        src: `/api/v1/workspaces/${workspaceId}/files/${file.name}`,
        name: file.original_name,
      })
    }
  }



  const nodeActions = [
    { label: 'Reselect', icon: <Edit3 size={14} />, onClick: () => setIsPickerOpen(true) },
  ]

  useDragMenu(getPos, () => nodeActions)

  if (!src) {
    return (
      <NodeViewWrapper className="file-node select-none border dark:border-neutral-700 rounded p-2 bg-gray-100 dark:bg-neutral-800">
        <div className="flex gap-2 w-full h-32">
          <button
            className="flex-1 rounded flex flex-col gap-2 items-center justify-center hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors text-gray-700 dark:text-gray-300"
            onClick={() => setIsPickerOpen(true)}
            disabled={!extension.options?.workspaceId}
          >
            <FolderOpen size={20} />
            <span className="text-sm">Choose File</span>
          </button>
        </div>
        {extension.options?.workspaceId && (
          <AllFilePickerDialog
            open={isPickerOpen}
            onOpenChange={setIsPickerOpen}
            workspaceId={extension.options.workspaceId}
            listFiles={extension.options.listFiles}
            upload={extension.options.upload}
            onSelect={handleSelectExistingFile}
          />
        )}
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper>
      <div
        className={`relative file-node select-none rounded-lg p-3 flex items-center gap-3 transition-all ${
          selected
            ? 'border-2 border-neutral-400 dark:border-neutral-500 bg-neutral-100 dark:bg-neutral-800'
            : 'border border-gray-300 dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800 hover:bg-gray-100 dark:hover:bg-neutral-800'
        }`}
      >
        <FileIcon size={20} className="text-blue-600 dark:text-blue-400 flex-shrink-0" />
        <a href={src} target="_blank" rel="noopener noreferrer" className="text-blue-700 dark:text-blue-400 hover:underline flex-1 truncate">
          {name || 'Unnamed file'}
        </a>
        <a
          href={src}
          download={name}
          className="p-1.5 text-muted-foreground hover:text-gray-900 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-neutral-800 rounded transition-colors"
          title="Download file"
        >
          <DownloadIcon size={16} />
        </a>
        {isTouchDevice && isEditable && (
          <NodeTouchMenu visible={selected} actions={nodeActions} />
        )}
        {extension.options?.workspaceId && (
          <AllFilePickerDialog
            open={isPickerOpen}
            onOpenChange={setIsPickerOpen}
            workspaceId={extension.options.workspaceId}
            listFiles={extension.options.listFiles}
            upload={extension.options.upload}
            onSelect={handleSelectExistingFile}
          />
        )}
      </div>
    </NodeViewWrapper>
  )
}

export default AttachmentComponent
