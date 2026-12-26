import { NodeViewProps, NodeViewWrapper } from "@/components/noteeditor/nodeView"
import { Edit3, CalendarDays } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { useTranslation } from "react-i18next"
import { useDragMenu, NodeTouchMenu } from "@/components/editor/DragMenuContext"
import CalendarEventChip from "@/components/calendar/CalendarEventChip"
import EventTimeFields from "@/components/calendar/EventTimeFields"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cleanTimes, isComplete, timesFromAttrs, timesToAttrs } from "@/lib/event-times"

const CalendarNodeComponent: React.FC<NodeViewProps> = ({ node, updateAttributes, selected, editor, getPos }) => {
  const { t } = useTranslation()
  const { date, title, description } = node.attrs
  const isEditable = editor.isEditable
  const isTouchDevice = window.matchMedia("(pointer: coarse)").matches
  const saved = () => ({ title: title ?? '', description: description ?? '', times: cleanTimes(timesFromAttrs(node.attrs)) })
  const [isEditing, setIsEditing] = useState(!date && !title)
  const [draft, setDraft] = useState(saved)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isEditing) setTimeout(() => titleRef.current?.focus(), 0)
  }, [isEditing])

  // A block may have only a title, or only a day.
  const canSave = draft.times.date ? isComplete(draft.times) : !!draft.title.trim()

  const startEditing = () => { setDraft(saved()); setIsEditing(true) }

  const handleSubmit = () => {
    if (!canSave) return
    updateAttributes({ ...timesToAttrs(draft.times), title: draft.title, description: draft.description })
    setIsEditing(false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Enter also picks a word in an input method.
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); handleSubmit() }
    if (e.key === 'Escape' && (date || title)) setIsEditing(false)
  }

  const nodeActions = [
    { label: t('common.edit'), icon: <Edit3 size={14} />, onClick: startEditing },
  ]

  useDragMenu(getPos, () => nodeActions)

  if (isEditing || (!date && !title)) {
    return (
      <NodeViewWrapper className="calendar-node select-none border dark:border-neutral-700 rounded p-3 bg-gray-100 dark:bg-neutral-800">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <CalendarDays size={18} />
            <span className="text-sm font-medium">{t('editor.CalendarNode')}</span>
          </div>
          <Input ref={titleRef} type="text" className="rounded-lg" placeholder={t('views.enterName')} aria-label={t('views.enterName')} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} onKeyDown={handleKeyDown} />
          <EventTimeFields value={draft.times} onChange={times => setDraft({ ...draft, times })} onKeyDown={handleKeyDown} />
          <textarea className="w-full rounded-lg border border-neutral-200 dark:border-neutral-600 bg-white dark:bg-neutral-800 px-3 py-2 text-sm text-neutral-900 dark:text-white placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/50 resize-none" placeholder={t('views.details')} aria-label={t('views.details')} rows={2} value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} onKeyDown={handleKeyDown} />
          <div className="flex gap-2">
            <Button size="sm" onClick={handleSubmit} disabled={!canSave}>{t('common.save')}</Button>
            {(date || title) && <Button size="sm" variant="outline" onClick={() => setIsEditing(false)}>{t('common.cancel')}</Button>}
          </div>
        </div>
      </NodeViewWrapper>
    )
  }

  return (
    <NodeViewWrapper>
      <div className="relative group my-1 px-1">
        <CalendarEventChip title={title} times={timesFromAttrs(node.attrs)} />
        {isTouchDevice && isEditable && (
          <NodeTouchMenu visible={selected} actions={nodeActions} />
        )}
      </div>
    </NodeViewWrapper>
  )
}

export default CalendarNodeComponent
