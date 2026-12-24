import { useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { FileText, Pencil, Search, Trash2 } from "lucide-react"
import { deleteView, getViews, updateView } from "@/api/view"
import type { View, ViewType } from "@/types/view"
import useCurrentWorkspaceId from "@/hooks/use-currentworkspace-id"
import { toast } from "@/stores/toast"
import { Modal } from "@/components/ui/modal"
import { Button } from "@/components/ui/button"
import useDocumentTitle from "@/hooks/use-document-title"
import LoadError from "@/components/loaderror/LoadError"
import OneColumn from "@/components/onecolumn/OneColumn"
import { VIEW_TYPES, VIEW_TYPE_INFO, viewPath } from "@/components/views/view-types"

const PAGE_SIZE = 50

/** Modal for renaming a view; saves only a non-empty, changed name. */
const RenameViewModal = ({ view, saving, onSave, onClose }: {
    view: View | null, saving: boolean, onSave: (name: string) => void, onClose: () => void,
}) => {
    const { t } = useTranslation()
    const [value, setValue] = useState("")
    useEffect(() => { if (view) setValue(view.name) }, [view])
    const name = value.trim()
    const canSave = !!view && !!name && name !== view.name && !saving
    const submit = () => { if (canSave) onSave(name) }
    return (
        <Modal open={!!view} onOpenChange={(open) => { if (!open && !saving) onClose() }} title={t("actions.rename")} className="max-w-[420px]" showClose>
            <form onSubmit={(e) => { e.preventDefault(); submit() }} className="space-y-4">
                <div>
                    <label htmlFor="rename-view" className="block text-sm font-medium mb-1">{t("common.name")}</label>
                    <input
                        id="rename-view"
                        autoFocus
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        className="w-full px-3 py-2 border dark:border-neutral-600 rounded-lg bg-white dark:bg-neutral-800 placeholder:text-placeholder focus:outline-none focus:ring-2 focus:ring-neutral-300 dark:focus:ring-neutral-600"
                    />
                </div>
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose} disabled={saving}>{t("actions.cancel")}</Button>
                    <Button type="submit" disabled={!canSave}>{t("actions.save")}</Button>
                </div>
            </form>
        </Modal>
    )
}

const chipClass = (active: boolean) =>
    `shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm border transition-colors ${active
        ? "border-transparent bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-900"
        : "border-neutral-200 dark:border-neutral-700 text-foreground hover:bg-icon-hover"}`

/**
 * Every view in the workspace (maps, calendars, kanbans, whiteboards, spreadsheets, tier lists),
 * including ones no note embeds any more, so they can still be opened or deleted.
 */
const ViewsPage = () => {
    const { t } = useTranslation()
    const workspaceId = useCurrentWorkspaceId()
    const queryClient = useQueryClient()
    const [type, setType] = useState<ViewType | null>(null)
    const [query, setQuery] = useState("")
    const observerRef = useRef<IntersectionObserver | null>(null)

    useDocumentTitle(t("menu.views"))

    const { data, isLoading, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useInfiniteQuery({
        queryKey: ["views", workspaceId, "list", type],
        queryFn: ({ pageParam }) => getViews(workspaceId, Number(pageParam), PAGE_SIZE, type ?? undefined),
        getNextPageParam: (lastPage, allPages) => lastPage.length === PAGE_SIZE ? allPages.length + 1 : undefined,
        initialPageParam: 1,
        enabled: !!workspaceId,
    })

    // The API has no name search, so the loaded pages are filtered here.
    const needle = query.trim().toLowerCase()
    const views = (data?.pages.flat() ?? []).filter((v) => !needle || v.name.toLowerCase().includes(needle))

    // Keep loading while a search hides most rows, so matches further down still show.
    useEffect(() => {
        if (needle && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) fetchNextPage()
    }, [needle, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage])

    const loadMoreRef = useCallback((node: HTMLDivElement | null) => {
        observerRef.current?.disconnect()
        if (node && hasNextPage && !isFetchingNextPage) {
            observerRef.current = new IntersectionObserver(
                (entries) => { if (entries[0].isIntersecting) fetchNextPage() },
                { rootMargin: "100px" },
            )
            observerRef.current.observe(node)
        }
    }, [hasNextPage, isFetchingNextPage, fetchNextPage])

    const deleteMutation = useMutation({
        mutationFn: (viewId: string) => deleteView(workspaceId, viewId),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["views", workspaceId] }),
        onError: () => toast.error(t("views.objectDeletedError")),
    })

    const [renaming, setRenaming] = useState<View | null>(null)
    const renameMutation = useMutation({
        mutationFn: ({ id, name }: { id: string, name: string }) => updateView(workspaceId, id, { name }),
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ["views", workspaceId] })
            queryClient.invalidateQueries({ queryKey: ["view", workspaceId, id] })
            setRenaming(null)
        },
        onError: () => toast.error(t("views.objectUpdatedError")),
    })

    const handleDelete = (view: View) => {
        if (window.confirm(`${t("views.deleteConfirm")}\n${t("views.deleteViewWarning")}`)) {
            deleteMutation.mutate(view.id)
        }
    }

    return <OneColumn>
        <div className="w-full px-4 xl:px-4">
            <div className="flex flex-col min-h-screen pb-6 max-w-3xl">
                <div className="py-2.5 flex items-center justify-between gap-2">
                    <div className="sm:text-xl font-semibold h-10 flex items-center min-w-0">
                        <span className="truncate">{t("menu.views")}</span>
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 focus-within:border-neutral-400 dark:focus-within:border-neutral-500">
                        <Search size={16} className="shrink-0 text-icon" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder={t("views.searchViews")}
                            className="w-32 sm:w-48 bg-transparent text-sm text-foreground placeholder:text-placeholder outline-none"
                        />
                    </div>
                </div>

                <div className="flex gap-2 pb-3 overflow-x-auto hide-scrollbar">
                    <button type="button" onClick={() => setType(null)} aria-pressed={type === null} className={chipClass(type === null)}>
                        {t("views.all")}
                    </button>
                    {VIEW_TYPES.map((vt) => {
                        const { icon: Icon, labelKey } = VIEW_TYPE_INFO[vt]
                        return (
                            <button key={vt} type="button" onClick={() => setType(vt)} aria-pressed={type === vt} className={chipClass(type === vt)}>
                                <Icon size={14} className="shrink-0 opacity-70" />
                                {t(labelKey)}
                            </button>
                        )
                    })}
                </div>

                <div className="w-full overflow-hidden rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800">
                    {isLoading ? (
                        <div className="divide-y divide-neutral-100 dark:divide-neutral-700 animate-pulse">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="flex items-center gap-3 px-4 py-3">
                                    <div className="h-9 w-9 rounded-md bg-neutral-100 dark:bg-neutral-700" />
                                    <div className="flex-1 space-y-2">
                                        <div className="h-4 w-1/3 rounded bg-neutral-100 dark:bg-neutral-700" />
                                        <div className="h-3 w-1/4 rounded bg-neutral-100 dark:bg-neutral-700" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : isError && !data ? (
                        <LoadError onRetry={() => refetch()} />
                    ) : views.length === 0 ? (
                        <div className="p-8 text-center text-sm text-icon">
                            {needle ? t("views.noMatch") : t("views.empty")}
                        </div>
                    ) : (
                        <div className="divide-y divide-neutral-100 dark:divide-neutral-700">
                            {views.map((view) => {
                                const info = VIEW_TYPE_INFO[view.type]
                                const Icon = info?.icon ?? FileText
                                return (
                                    <div key={view.id} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-700/40">
                                        <div className="shrink-0 grid place-items-center h-9 w-9 rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 text-icon">
                                            <Icon size={18} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <Link to={viewPath(workspaceId, view.type, view.id)} className="block truncate font-medium text-foreground hover:underline">
                                                {view.name || (info ? t(info.labelKey) : view.type)}
                                            </Link>
                                            <div className="mt-0.5 flex gap-1.5 text-xs text-icon">
                                                {info && <span>{t(info.labelKey)}</span>}
                                                {info && <span aria-hidden>·</span>}
                                                <span>{t("views.updatedAt")} {new Date(view.updated_at).toLocaleDateString()}</span>
                                            </div>
                                            {/* A view can be embedded in several notes, or in none. */}
                                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                                                {view.notes?.length ? (
                                                    <>
                                                        <span className="text-icon">{t("views.usedIn")}</span>
                                                        {view.notes.map((note) => (
                                                            <Link
                                                                key={note.id}
                                                                to={`/workspaces/${workspaceId}/notes/${note.id}`}
                                                                className="inline-flex items-center gap-1 max-w-[12rem] px-2 py-0.5 rounded-md bg-icon-hover text-foreground hover:bg-neutral-200 dark:hover:bg-neutral-600"
                                                            >
                                                                <FileText size={12} className="shrink-0 text-icon" />
                                                                <span className="truncate">{note.title || t("notes.untitled")}</span>
                                                            </Link>
                                                        ))}
                                                    </>
                                                ) : (
                                                    <span className="px-2 py-0.5 rounded-md border border-dashed border-neutral-300 dark:border-neutral-600 text-icon">
                                                        {t("views.notEmbedded")}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setRenaming(view)}
                                            title={t("actions.rename")}
                                            aria-label={t("actions.rename")}
                                            className="shrink-0 mt-1 p-1.5 rounded-md text-icon hover:bg-icon-hover hover:text-foreground disabled:opacity-50"
                                        >
                                            <Pencil size={15} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(view)}
                                            disabled={deleteMutation.isPending}
                                            title={t("actions.delete")}
                                            aria-label={t("actions.delete")}
                                            className="shrink-0 mt-1 p-1.5 rounded-md text-icon hover:bg-icon-hover hover:text-red-500 disabled:opacity-50"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                    {hasNextPage && <div ref={loadMoreRef} className="h-4" />}
                </div>
            </div>
        </div>
        <RenameViewModal
            view={renaming}
            saving={renameMutation.isPending}
            onSave={(name) => renaming && renameMutation.mutate({ id: renaming.id, name })}
            onClose={() => setRenaming(null)}
        />
    </OneColumn>
}

export default ViewsPage
