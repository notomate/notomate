import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Modal } from "@/components/ui/modal"
import type { Tier } from "@/types/view"
import { LETTER_TIERS, newTierId, TIER_COLORS } from "./tiers"

interface Props {
    tiers: Tier[]
    onSave: (tiers: Tier[]) => void
    onClose: () => void
}

const iconButtonClass = "shrink-0 p-1.5 rounded-md text-icon hover:bg-icon-hover hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"

/** Names, colours, order and number of tiers. Nothing changes on the board until it is saved. */
const TierSettingsDialog = ({ tiers, onSave, onClose }: Props) => {
    const { t } = useTranslation()
    const [draft, setDraft] = useState(tiers)

    const templates = [
        LETTER_TIERS,
        [t("tierList.templateTop"), t("tierList.templateGreat"), t("tierList.templateAverage"), t("tierList.templateWorst")],
    ]

    // Tiers keep their ids by position, so the cards on them stay ranked.
    const applyTemplate = (names: string[]) =>
        setDraft(names.map((name, i) => ({ id: draft[i]?.id ?? newTierId(), name, color: TIER_COLORS[i] })))

    const change = (id: string, patch: Partial<Tier>) =>
        setDraft(draft.map((tier) => (tier.id === id ? { ...tier, ...patch } : tier)))

    const swap = (a: number, b: number) => {
        const next = [...draft];
        [next[a], next[b]] = [next[b], next[a]]
        setDraft(next)
    }

    const canSave = draft.every((tier) => tier.name.trim())

    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={t("tierList.customizeTiers")} showClose>
            <form
                onSubmit={(e) => {
                    e.preventDefault()
                    if (canSave) onSave(draft.map((tier) => ({ ...tier, name: tier.name.trim() })))
                }}
            >
                <div className="mb-1.5 text-sm font-medium">{t("tierList.templates")}</div>
                <div className="flex flex-wrap gap-2 mb-4">
                    {templates.map((names) => (
                        <Button key={names.join()} type="button" variant="outline" size="sm" onClick={() => applyTemplate(names)}>
                            {names.join(" / ")}
                        </Button>
                    ))}
                </div>

                <div className="max-h-[45vh] overflow-y-auto -mx-1 px-1 py-1 space-y-2">
                    {draft.map((tier, i) => (
                        <div key={tier.id} className="flex items-center gap-1.5">
                            <input
                                type="color"
                                value={tier.color}
                                onChange={(e) => change(tier.id, { color: e.target.value })}
                                aria-label={t("views.color")}
                                className="shrink-0 w-10 h-10 p-1 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-transparent cursor-pointer"
                            />
                            <Input
                                value={tier.name}
                                onChange={(e) => change(tier.id, { name: e.target.value })}
                                placeholder={t("tierList.tierName")}
                                aria-label={t("tierList.tierName")}
                                className="flex-1 min-w-0"
                            />
                            <button type="button" className={iconButtonClass} disabled={i === 0} onClick={() => swap(i, i - 1)} title={t("tierList.moveUp")} aria-label={t("tierList.moveUp")}>
                                <ArrowUp size={16} />
                            </button>
                            <button type="button" className={iconButtonClass} disabled={i === draft.length - 1} onClick={() => swap(i, i + 1)} title={t("tierList.moveDown")} aria-label={t("tierList.moveDown")}>
                                <ArrowDown size={16} />
                            </button>
                            <button type="button" className={`${iconButtonClass} hover:text-red-500`} disabled={draft.length === 1} onClick={() => setDraft(draft.filter((d) => d.id !== tier.id))} title={t("actions.delete")} aria-label={t("actions.delete")}>
                                <Trash2 size={16} />
                            </button>
                        </div>
                    ))}
                </div>

                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    onClick={() => setDraft([...draft, { id: newTierId(), name: "", color: TIER_COLORS[draft.length % TIER_COLORS.length] }])}
                >
                    <Plus size={14} />
                    {t("tierList.addTier")}
                </Button>
                <p className="mt-2 text-xs text-muted-foreground">{t("tierList.deleteTierHint")}</p>

                <div className="mt-5 flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={!canSave}>{t("common.save")}</Button>
                </div>
            </form>
        </Modal>
    )
}

export default TierSettingsDialog
