import { ReactNode, useState, useEffect, useRef } from "react"
import { useTranslation } from "react-i18next"
import { useLocation } from "react-router-dom"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getNote } from "@/api/note"
import { updateView } from "@/api/view"
import useDocumentTitle from "@/hooks/use-document-title"
import EditableDiv from "@/components/editablediv/EditableDiv"
import SectionPage from "@/components/sectionpage/SectionPage"
import type { View } from "@/types/view"
import type { ViewPageState } from "../view-types"

interface ViewPageProps {
    view: View
    workspaceId: string
    actions?: ReactNode
    /** Of the area below the header; by default the view fills it and scrolls itself. */
    className?: string
    children: ReactNode
}

/**
 * A single view's page: the section header, with the view's name to edit in place.
 * It leads back to the note the view was opened from, or else to the list of views.
 */
const ViewPage = ({ view, workspaceId, actions, className = "p-0 overflow-hidden", children }: ViewPageProps) => {
    const { id: viewId, name: viewName, type: viewType } = view
    const { t } = useTranslation()
    const queryClient = useQueryClient()
    const [localName, setLocalName] = useState(viewName)
    useDocumentTitle(localName || t("notes.untitled"))

    const fromNoteId = (useLocation().state as ViewPageState | null)?.fromNoteId
    // gcTime: 0 as on the note's own page, which must not start from an old copy.
    const { data: fromNote, isLoading: isFromNoteLoading } = useQuery({
        queryKey: ['note', workspaceId, fromNoteId],
        queryFn: () => getNote(workspaceId, fromNoteId!),
        enabled: !!fromNoteId,
        retry: false,
        gcTime: 0,
    })
    // A note that is gone can't be returned to.
    const parent = fromNoteId && (fromNote || isFromNoteLoading)
        ? { label: fromNote ? fromNote.title || t("notes.untitled") : "…", to: `/workspaces/${workspaceId}/notes/${fromNoteId}`, truncate: true }
        : { label: t("menu.views"), to: `/workspaces/${workspaceId}/views` }

    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
    const lastSaved = useRef(viewName)

    useEffect(() => {
        setLocalName(viewName)
        lastSaved.current = viewName
    }, [viewName])

    const updateMutation = useMutation({
        mutationFn: (name: string) => updateView(workspaceId, viewId, { name }),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['view', workspaceId, viewId] })
            queryClient.invalidateQueries({ queryKey: ['views', workspaceId] })
            queryClient.invalidateQueries({ queryKey: ['views', workspaceId, viewType] })
        }
    })

    const handleNameChange = (name: string) => {
        setLocalName(name)
        if (debounceTimer.current) clearTimeout(debounceTimer.current)
        debounceTimer.current = setTimeout(() => {
            const trimmed = name.trim()
            if (trimmed && trimmed !== lastSaved.current) {
                lastSaved.current = trimmed
                updateMutation.mutate(trimmed)
            }
        }, 500)
    }

    return (
        <SectionPage
            parents={[parent]}
            title={
                // A name is one line: Enter finishes editing it.
                <div onBlur={(e) => { e.target.scrollLeft = 0 }} onKeyDown={(e) => {
                    if (e.key !== "Enter" || e.nativeEvent.isComposing) return
                    e.preventDefault()
                    if (e.target instanceof HTMLElement) e.target.blur()
                }}>
                    <EditableDiv
                        value={localName}
                        onChange={handleNameChange}
                        placeholder={t("notes.untitled")}
                        className="truncate focus:text-clip outline-none"
                    />
                </div>
            }
            actions={actions}
            className={className}
        >
            {children}
        </SectionPage>
    )
}

export default ViewPage
