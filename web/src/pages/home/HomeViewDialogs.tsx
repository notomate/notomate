import { useState } from "react"
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"
import type { HomeView } from "@/api/home"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Modal } from "@/components/ui/modal"
import { SelectField } from "@/components/ui/select-field"
import { homeViewIcon, newHomeViewId } from "./home-views"

const MAX_NAME = 40
/** SelectField value for "a new one". */
const NEW = "new"

// 16px on phones: iOS zooms the page into smaller inputs on focus.
const inputClass = "text-base lg:text-sm"

interface DialogProps {
    views: HomeView[]
    onSave: (views: HomeView[]) => void
    onClose: () => void
}

/** Keeps the page's filters as a new view, or puts them in place of a view's own. */
export const SaveViewDialog = ({ filters, views, onSave, onClose }: DialogProps & { filters: string }) => {
    const { t } = useTranslation()
    const [target, setTarget] = useState(NEW)
    const [name, setName] = useState("")

    const submit = () => {
        const trimmed = name.trim()
        if (target !== NEW) onSave(views.map((v) => v.id === target ? { ...v, filters } : v))
        else if (trimmed) onSave([...views, { id: newHomeViewId(), name: trimmed, filters }])
        else return
        onClose()
    }

    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={t("pages.home.saveView")}>
            <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
                {views.length > 0 && (
                    <SelectField
                        aria-label={t("pages.home.saveView")}
                        value={target}
                        onChange={setTarget}
                        className="h-10 rounded-xl text-sm"
                        options={[
                            { value: NEW, label: t("pages.home.newView") },
                            ...views.map((v) => ({ value: v.id, label: t("pages.home.updateView", { name: v.name, interpolation: { escapeValue: false } }) })),
                        ]}
                    />
                )}
                {target === NEW && (
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="home-view-name">{t("common.name")}</Label>
                        <Input id="home-view-name" autoFocus value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} className={inputClass} />
                    </div>
                )}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={target === NEW && !name.trim()}>{t("common.save")}</Button>
                </div>
            </form>
        </Modal>
    )
}

/** Renames, orders and removes the views. */
export const CustomizeViewsDialog = ({ views, onSave, onClose }: DialogProps) => {
    const { t } = useTranslation()
    const [draft, setDraft] = useState(views)

    const move = (index: number, by: number) => setDraft((prev) => {
        const next = [...prev]
        next.splice(index + by, 0, ...next.splice(index, 1))
        return next
    })
    const submit = () => {
        // An emptied name goes back to the one before.
        onSave(draft.map((v) => ({ ...v, name: v.name.trim() || (views.find((x) => x.id === v.id)?.name ?? "") })))
        onClose()
    }

    const iconButton = "shrink-0 p-2 rounded-md text-muted-foreground hover:bg-neutral-100 dark:hover:bg-neutral-700 disabled:opacity-30 disabled:hover:bg-transparent"
    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={t("pages.home.customizeViews")}>
            <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
                <p className="text-sm text-muted-foreground">{t("pages.home.customizeHint")}</p>
                {draft.length > 0 && <ul className="flex flex-col gap-2 max-h-[50svh] overflow-y-auto -mx-1 px-1 py-1">
                    {draft.map((v, i) => {
                        const Icon = homeViewIcon(v.filters)
                        return (
                            <li key={v.id} className="flex items-center gap-1">
                                <Icon size={16} className="shrink-0 me-1.5 text-muted-foreground" />
                                <Input
                                    aria-label={t("common.name")}
                                    value={v.name}
                                    maxLength={MAX_NAME}
                                    onChange={(e) => setDraft((prev) => prev.map((x) => x.id === v.id ? { ...x, name: e.target.value } : x))}
                                    className={`flex-1 min-w-0 ${inputClass}`}
                                />
                                <button type="button" className={iconButton} disabled={i === 0} onClick={() => move(i, -1)} title={t("tierList.moveUp")} aria-label={`${t("tierList.moveUp")}: ${v.name}`}><ArrowUp size={16} /></button>
                                <button type="button" className={iconButton} disabled={i === draft.length - 1} onClick={() => move(i, 1)} title={t("tierList.moveDown")} aria-label={`${t("tierList.moveDown")}: ${v.name}`}><ArrowDown size={16} /></button>
                                <button type="button" className={iconButton} onClick={() => setDraft((prev) => prev.filter((x) => x.id !== v.id))} title={t("actions.delete")} aria-label={`${t("actions.delete")}: ${v.name}`}><Trash2 size={16} /></button>
                            </li>
                        )
                    })}
                </ul>}
                <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
                    <Button type="submit">{t("common.save")}</Button>
                </div>
            </form>
        </Modal>
    )
}
