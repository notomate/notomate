import { FC, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { X, Send, Pencil, Trash2, MoreVertical, ChevronDown } from "lucide-react"
import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { CommentData, createComment, deleteComment, getComments, updateComment } from "@/api/comment"
import { getWorkspaceMembers } from "@/api/workspace"
import { COMMENT_CLICK_EVENT } from "@/components/noteeditor/NoteEditor"
import { useCurrentUserStore } from "@/stores/current-user"
import { useToastStore } from "@/stores/toast"
import Avatar from "@/components/avatar/Avatar"
import CommentEditor from "./CommentEditor"
import { renderCommentBody } from "./commentMarkdown"
import useMobileSheet from "@/hooks/use-mobile-sheet"
import { BottomSheet } from "@/components/ui/bottom-sheet"

interface CommentSidebarProps {
  workspaceId: string
  noteId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Only list comments: no composer, replies or edit menu (e.g. a public note on Explore). */
  readOnly?: boolean
}

function formatRelativeTime(t: (key: string, opts?: any) => string, dateString?: string) {
  const date = new Date(dateString ?? "")
  const now = new Date()
  const diff = (now.getTime() - date.getTime()) / 1000
  if (diff < 60) return t("time.just_now")
  if (diff < 3600) return t("time.minutes_ago", { count: Math.floor(diff / 60) })
  if (diff < 86400) return t("time.hours_ago", { count: Math.floor(diff / 3600) })
  const y = date.getFullYear()
  const m = (date.getMonth() + 1).toString().padStart(2, "0")
  const d = date.getDate().toString().padStart(2, "0")
  return y === now.getFullYear() ? t("time.date_md", { month: m, day: d }) : t("time.date_ymd", { year: y, month: m, day: d })
}

const CommentSidebar: FC<CommentSidebarProps> = ({ workspaceId, noteId, open, onOpenChange, readOnly = false }) => {
  const { t } = useTranslation()
  const { user } = useCurrentUserStore()
  const { addToast } = useToastStore()
  const queryClient = useQueryClient()

  const [composerFocusKey, setComposerFocusKey] = useState(0)
  const [composerExpanded, setComposerExpanded] = useState(false)
  const [composerBody, setComposerBody] = useState("")
  const [mobileComposerOpen, setMobileComposerOpen] = useState(false)
  const [expandedReplyThreads, setExpandedReplyThreads] = useState<Set<string>>(new Set())
  const [expandedReplies, setExpandedReplies] = useState<Set<string>>(new Set())
  const [replyBodies, setReplyBodies] = useState<Record<string, string>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState("")
  const [highlightedThreadId, setHighlightedThreadId] = useState<string | null>(null)
  const [orphanedThreadIds, setOrphanedThreadIds] = useState<Set<string>>(new Set())
  const threadRefs = useRef<Record<string, HTMLDivElement | null>>({})

  // Below lg, the sidebar becomes a draggable bottom sheet.
  const bodyRef = useRef<HTMLDivElement>(null)
  const { isHidden, isDragging, dragStyle, dragHandleProps } = useMobileSheet({
    open,
    onClose: () => onOpenChange(false),
    scrollRef: bodyRef,
  })

  const queryKey = ["comments", workspaceId, noteId]

  const { data: comments = [] } = useQuery({
    queryKey,
    queryFn: () => getComments(workspaceId, noteId),
    enabled: !!workspaceId && !!noteId,
  })

  const { data: members = [] } = useQuery({
    queryKey: ["workspaceMembers", workspaceId],
    queryFn: () => getWorkspaceMembers(workspaceId),
    enabled: !!workspaceId && !readOnly,
  })

  const threads = useMemo(() => {
    const grouped = new Map<string, CommentData[]>()
    for (const comment of comments) {
      const list = grouped.get(comment.thread_id) ?? []
      list.push(comment)
      grouped.set(comment.thread_id, list)
    }
    return Array.from(grouped.values()).sort((a, b) => b[0].created_at.localeCompare(a[0].created_at))
  }, [comments])

  // Recompute which threads' anchor marks are no longer present in the editor DOM.
  // General comments (no quoted text) have no mark to begin with, so they're never orphaned.
  // The editor's content loads asynchronously (REST snapshot first, then swapped for the
  // synced Y.js doc once collaboration is ready), so the marked span may not exist in the
  // DOM yet the moment `threads` first resolves. A MutationObserver keeps this in sync with
  // however/whenever the editor's content actually settles, instead of computing it once.
  // Read-only pages show the note through the renderer, which draws no anchor marks.
  useEffect(() => {
    if (readOnly) return
    let timeout: ReturnType<typeof setTimeout> | null = null
    const recompute = () => {
      const orphaned = new Set<string>()
      threads.forEach(thread => {
        const anchor = thread[0]
        if (!anchor.quoted_text) return
        if (!document.querySelector(`[data-comment-thread-id="${anchor.thread_id}"]`)) {
          orphaned.add(anchor.thread_id)
        }
      })
      setOrphanedThreadIds(orphaned)
    }

    recompute()

    const observer = new MutationObserver(() => {
      if (timeout) clearTimeout(timeout)
      timeout = setTimeout(recompute, 150)
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-comment-thread-id'],
    })

    return () => {
      if (timeout) clearTimeout(timeout)
      observer.disconnect()
    }
  }, [threads, readOnly])

  // Clicking a highlighted comment span in the editor scrolls/highlights the matching thread.
  useEffect(() => {
    const handler = (event: Event) => {
      const { threadId } = (event as CustomEvent).detail || {}
      if (!threadId) return
      onOpenChange(true)
      setHighlightedThreadId(threadId)
      requestAnimationFrame(() => {
        threadRefs.current[threadId]?.scrollIntoView({ behavior: "smooth", block: "center" })
      })
      window.setTimeout(() => setHighlightedThreadId(current => (current === threadId ? null : current)), 2000)
    }
    document.addEventListener(COMMENT_CLICK_EVENT, handler)
    return () => document.removeEventListener(COMMENT_CLICK_EVENT, handler)
  }, [onOpenChange])

  const createMutation = useMutation({
    mutationFn: (vars: { threadId?: string; body: string }) =>
      createComment(workspaceId, noteId, vars),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: () => addToast({ title: t("comments.createFailed"), type: "error" }),
  })

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; body: string }) => updateComment(workspaceId, noteId, vars.id, vars.body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: () => addToast({ title: t("comments.updateFailed"), type: "error" }),
  })

  const deleteMutation = useMutation({
    mutationFn: (comment: CommentData) => deleteComment(workspaceId, noteId, comment.id),
    onSuccess: (_data, comment) => {
      const remaining = comments.filter(c => c.id !== comment.id && c.thread_id === comment.thread_id)
      queryClient.invalidateQueries({ queryKey })
      if (remaining.length === 0) {
        document.dispatchEvent(new CustomEvent("note-comment-mark-remove", { detail: { threadId: comment.thread_id } }))
      }
    },
    onError: () => addToast({ title: t("comments.deleteFailed"), type: "error" }),
  })

  const handleSubmitComposer = () => {
    if (!composerBody.trim()) return
    createMutation.mutate({ body: composerBody.trim() })
    setComposerBody("")
  }

  const handleSubmitReply = (threadId: string) => {
    const body = (replyBodies[threadId] ?? "").trim()
    if (!body) return
    createMutation.mutate({ threadId, body })
    setReplyBodies(prev => ({ ...prev, [threadId]: "" }))
    setExpandedReplies(prev => new Set(prev).add(threadId))
  }

  const openReply = (threadId: string) => {
    setExpandedReplyThreads(prev => new Set(prev).add(threadId))
  }

  const collapseReplyIfEmpty = (threadId: string) => {
    if ((replyBodies[threadId] ?? "").trim()) return
    setExpandedReplyThreads(prev => {
      if (!prev.has(threadId)) return prev
      const next = new Set(prev)
      next.delete(threadId)
      return next
    })
  }

  const handleStartEdit = (comment: CommentData) => {
    setEditingId(comment.id)
    setEditingBody(comment.body)
  }

  const handleSubmitEdit = () => {
    if (!editingId || !editingBody.trim()) return
    updateMutation.mutate({ id: editingId, body: editingBody.trim() })
    setEditingId(null)
    setEditingBody("")
  }

  const handleDelete = (comment: CommentData) => {
    if (!confirm(t("comments.confirmDelete"))) return
    deleteMutation.mutate(comment)
  }

  const toggleReplies = (threadId: string) => {
    setExpandedReplies(prev => {
      const next = new Set(prev)
      if (next.has(threadId)) next.delete(threadId)
      else next.add(threadId)
      return next
    })
  }

  const renderCommentItem = (comment: CommentData, index: number) => (
    <div
      key={comment.id}
      className={`flex gap-2 ${index > 0 ? "ml-8 dark:border-neutral-700" : ""}`}
    >
      <Avatar name={comment.created_by_name} avatarUrl={comment.created_by_avatar_url} size={index > 0 ? 20 : 24} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-gray-700 dark:text-gray-200 truncate">{comment.created_by_name}</span>
          <span className="text-xs text-muted-foreground">{formatRelativeTime(t, comment.created_at)}</span>
          {comment.edited && <span className="text-xs text-muted-foreground">{t("comments.edited")}</span>}
          {!readOnly && user?.id === comment.created_by && editingId !== comment.id && (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="ml-auto p-0.5 text-muted-foreground hover:text-gray-700 dark:hover:text-gray-200 shrink-0">
                  <MoreVertical size={14} />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={4}
                  className="min-w-[140px] bg-white dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 border dark:border-neutral-700 rounded-lg shadow-lg p-1 z-popover"
                >
                  <DropdownMenu.Item
                    className="flex items-center gap-2 px-2 py-1.5 text-xs rounded cursor-pointer outline-none hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    onSelect={() => handleStartEdit(comment)}
                  >
                    <Pencil size={12} />
                    {t("actions.edit")}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    className="flex items-center gap-2 px-2 py-1.5 text-xs rounded cursor-pointer outline-none text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
                    onSelect={() => handleDelete(comment)}
                  >
                    <Trash2 size={12} />
                    {t("actions.delete")}
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          )}
        </div>

        {editingId === comment.id ? (
          <div className="mt-1">
            <CommentEditor
              autoFocus
              className="text-sm"
              minHeight={64}
              value={editingBody}
              onChange={setEditingBody}
              members={members}
              workspaceId={workspaceId}
            />
            <div className="flex justify-end gap-2 mt-1">
              <button className="text-xs px-2 py-1 text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300" onClick={() => setEditingId(null)}>
                {t("actions.cancel")}
              </button>
              <button className="text-xs px-3 py-1 bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active rounded disabled:opacity-50" disabled={!editingBody.trim()} onClick={handleSubmitEdit}>
                {t("actions.save")}
              </button>
            </div>
          </div>
        ) : (
          <div
            className="note-comment-body text-sm text-gray-700 dark:text-gray-300 break-words"
            dangerouslySetInnerHTML={{ __html: renderCommentBody(comment.body) }}
          />
        )}
      </div>
    </div>
  )

  if (!open && isHidden) {
    return null
  }

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/70 z-drawer-backdrop lg:hidden" onClick={() => onOpenChange(false)} />
      )}
      <aside
        className={`fixed bottom-0 left-0 right-0 z-drawer max-h-[calc(100dvh-var(--mobile-topbar-height))] rounded-t-2xl dark:max-lg:ring-1 dark:max-lg:ring-white/10
        ${open ? "translate-y-0" : "translate-y-full lg:translate-y-0"}
        ${open ? "" : "lg:hidden"}
        ${isDragging ? "" : "transition-transform duration-300 ease-out"}
        lg:static lg:translate-y-0 lg:max-h-none lg:rounded-none lg:h-full lg:w-80 lg:shrink-0
        flex flex-col border-l dark:border-neutral-700 bg-white dark:bg-neutral-900 overflow-hidden`}
        style={dragStyle}
      >
        <div
          className="shrink-0 flex items-center justify-center py-2 cursor-grab active:cursor-grabbing lg:hidden touch-none"
          {...dragHandleProps}
        >
          <div className="w-10 h-1 bg-gray-300 dark:bg-gray-600 rounded-full" />
        </div>

        <div className="hidden lg:flex items-center justify-between px-4 py-3 border-b dark:border-neutral-700 shrink-0">
          <h2 className="text-sm font-medium text-gray-700 dark:text-gray-200">{t("comments.title")}</h2>
          <button className="p-1 text-muted-foreground hover:text-gray-700 dark:hover:text-gray-200" onClick={() => onOpenChange(false)}>
            <X size={16} />
          </button>
        </div>

        {!readOnly && <div className="hidden lg:block p-3 border-b dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800/50 shrink-0">
          {composerExpanded ? (
            <>
              <div className="flex gap-2 items-start">
                <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={24} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-gray-700 dark:text-gray-200 mb-1 truncate">{user?.name}</div>
                  <div className="flex gap-2 items-end">
                    <CommentEditor
                      key={composerFocusKey}
                      autoFocus={composerFocusKey > 0}
                      className="text-sm"
                      minHeight={56}
                      placeholder={t("comments.composerPlaceholder") as string}
                      value={composerBody}
                      onChange={setComposerBody}
                      onBlur={() => { if (!composerBody.trim()) setComposerExpanded(false) }}
                      members={members}
                      workspaceId={workspaceId}
                    />
                    <button
                      className="p-1.5 text-primary disabled:opacity-40 shrink-0"
                      disabled={!composerBody.trim()}
                      onClick={handleSubmitComposer}
                    >
                      <Send size={16} />
                    </button>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <button
              type="button"
              className="w-full flex items-center gap-2 text-left"
              onClick={() => { setComposerExpanded(true); setComposerFocusKey(k => k + 1) }}
            >
              <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={24} />
              <span className="flex-1 text-sm text-muted-foreground border dark:border-neutral-600 rounded px-3 py-1.5 hover:border-gray-300 dark:hover:border-neutral-500 hover:text-gray-700 dark:hover:text-gray-300">
                {t("comments.composerPlaceholder")}
              </span>
            </button>
          )}
        </div>}

        <div ref={bodyRef} className="flex-1 overflow-y-auto">
        {threads.map(thread => {
          const anchor = thread[0]
          const replies = thread.slice(1)
          const isOrphaned = orphanedThreadIds.has(anchor.thread_id)
          const repliesExpanded = expandedReplies.has(anchor.thread_id)
          return (
            <div
              key={anchor.thread_id}
              ref={el => { threadRefs.current[anchor.thread_id] = el }}
              className={`p-4 border-b dark:border-neutral-700 transition-colors ${highlightedThreadId === anchor.thread_id ? "bg-primary-lighter dark:bg-primary-light/20" : ""}`}
            >
              {anchor.quoted_text && (
                <blockquote className={`text-xs italic border-l-2 pl-2 mb-3 line-clamp-3 ${isOrphaned ? "text-muted-foreground border-gray-300 dark:text-muted-foreground dark:border-neutral-600" : "text-muted-foreground border-primary/40"}`}>
                  {anchor.quoted_text}
                  {isOrphaned && <span className="block not-italic mt-1 text-xs text-muted-foreground">{t("comments.orphaned")}</span>}
                </blockquote>
              )}

              <div className="flex flex-col gap-3">
                {renderCommentItem(anchor, 0)}
              </div>

              {replies.length > 0 && (
                <button
                  type="button"
                  className="mt-2 ml-8 flex items-center gap-1 text-xs text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300"
                  onClick={() => toggleReplies(anchor.thread_id)}
                >
                  <ChevronDown size={12} className={`transition-transform duration-200 ${repliesExpanded ? "rotate-180" : ""}`} />
                  {repliesExpanded ? t("comments.hideReplies") : t("comments.showReplies", { count: replies.length })}
                </button>
              )}

              {repliesExpanded && (
                <div className="flex flex-col gap-3 mt-3">
                  {replies.map((comment, index) => renderCommentItem(comment, index + 1))}
                </div>
              )}

              {readOnly ? null : expandedReplyThreads.has(anchor.thread_id) ? (
                <div className="mt-3 flex gap-2 items-start ml-8 border-l-2 border-transparent">
                  <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={20} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-gray-700 dark:text-gray-200 mb-1 truncate">{user?.name}</div>
                    <div className="flex gap-2 items-end">
                      <CommentEditor
                        autoFocus
                        className="text-sm"
                        minHeight={48}
                        placeholder={t("comments.replyPlaceholder") as string}
                        value={replyBodies[anchor.thread_id] ?? ""}
                        onChange={value => setReplyBodies(prev => ({ ...prev, [anchor.thread_id]: value }))}
                        onBlur={() => collapseReplyIfEmpty(anchor.thread_id)}
                        members={members}
                        workspaceId={workspaceId}
                      />
                      <button
                        className="p-1.5 text-primary disabled:opacity-40"
                        disabled={!(replyBodies[anchor.thread_id] ?? "").trim()}
                        onClick={() => handleSubmitReply(anchor.thread_id)}
                      >
                        <Send size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="mt-3 ml-8 text-xs text-muted-foreground hover:text-gray-700 dark:hover:text-gray-300"
                  onClick={() => openReply(anchor.thread_id)}
                >
                  {t("comments.replyPlaceholder")}
                </button>
              )}
            </div>
          )
        })}
        </div>

        {/* Below lg the composer sits pinned to the bottom of the sheet and opens its own sheet on top. */}
        {!readOnly && (
          <div className="lg:hidden shrink-0 border-t dark:border-neutral-700 bg-gray-50 dark:bg-neutral-800/50 px-3 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))]">
            <button
              type="button"
              className="w-full flex items-center gap-2 text-left"
              onClick={() => setMobileComposerOpen(true)}
            >
              <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={24} />
              <span className={`flex-1 min-w-0 truncate text-sm border dark:border-neutral-600 rounded-full bg-white dark:bg-neutral-900 px-3 py-1.5 ${composerBody.trim() ? "text-gray-700 dark:text-gray-300" : "text-muted-foreground"}`}>
                {composerBody.trim() ? composerBody : t("comments.composerPlaceholder")}
              </span>
            </button>
          </div>
        )}
      </aside>

      {!readOnly && (
        <BottomSheet stacked open={mobileComposerOpen} onOpenChange={setMobileComposerOpen} className="lg:hidden">
          <div className="px-3 pt-2 pb-2">
            <div className="flex gap-2 items-start">
              <Avatar name={user?.name} avatarUrl={user?.avatar_url} size={24} />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-gray-700 dark:text-gray-200 mb-1 truncate">{user?.name}</div>
                <div className="flex gap-2 items-end">
                  {mobileComposerOpen && (
                    <CommentEditor
                      autoFocus
                      className="text-sm"
                      minHeight={96}
                      placeholder={t("comments.composerPlaceholder") as string}
                      value={composerBody}
                      onChange={setComposerBody}
                      members={members}
                      workspaceId={workspaceId}
                    />
                  )}
                  <button
                    className="p-1.5 text-primary disabled:opacity-40 shrink-0"
                    disabled={!composerBody.trim()}
                    onClick={() => { handleSubmitComposer(); setMobileComposerOpen(false) }}
                  >
                    <Send size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </BottomSheet>
      )}
    </>
  )
}

export default CommentSidebar
