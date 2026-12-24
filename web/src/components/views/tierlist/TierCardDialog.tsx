import { useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import { ImagePlus, LoaderCircle, Trash2, X } from "lucide-react"
import ProgressiveImage from "@/components/image/ProgressiveImage"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Modal } from "@/components/ui/modal"
import { SelectField } from "@/components/ui/select-field"
import { toast } from "@/stores/toast"
import type { Tier } from "@/types/view"
import { UNRANKED, type TierCard } from "./tiers"

export interface CardForm {
    title: string
    image?: string
    note?: string
    tierId: string
}

interface Props {
    /** The card to edit; none adds a new one. */
    card?: TierCard
    tierId: string
    tiers: Tier[]
    saving: boolean
    uploadImage: (file: File) => Promise<string>
    onSave: (form: CardForm) => void
    onDelete: () => void
    onClose: () => void
}

const TierCardDialog = ({ card, tierId: initialTierId, tiers, saving, uploadImage, onSave, onDelete, onClose }: Props) => {
    const { t } = useTranslation()
    const [title, setTitle] = useState(card?.title ?? "")
    const [image, setImage] = useState(card?.data.image)
    const [note, setNote] = useState(card?.data.note ?? "")
    const [tierId, setTierId] = useState(initialTierId)
    const [uploading, setUploading] = useState(false)
    const fileRef = useRef<HTMLInputElement>(null)

    const canSave = !!title.trim() && !uploading && !saving

    const handleFile = async (file: File | undefined) => {
        if (!file) return
        setUploading(true)
        try {
            setImage(await uploadImage(file))
        } catch {
            toast.error(t("tierList.imageUploadFailed"))
        } finally {
            setUploading(false)
        }
    }

    return (
        <Modal open onOpenChange={(open) => { if (!open) onClose() }} title={card ? t("tierList.editCard") : t("tierList.addCard")} showClose className="max-w-[420px]">
            <form
                onSubmit={(e) => {
                    e.preventDefault()
                    if (canSave) onSave({ title: title.trim(), image, note: note.trim() || undefined, tierId })
                }}
                className="space-y-4"
            >
                <div className="flex gap-4">
                    <div className="relative shrink-0">
                        <button
                            type="button"
                            onClick={() => fileRef.current?.click()}
                            disabled={uploading}
                            title={t("tierList.chooseImage")}
                            aria-label={t("tierList.chooseImage")}
                            className="block w-24 h-24 rounded-md overflow-hidden border border-dashed border-neutral-300 dark:border-neutral-600 text-icon hover:bg-icon-hover"
                        >
                            {uploading ? (
                                <LoaderCircle size={20} className="mx-auto animate-spin" />
                            ) : image ? (
                                <ProgressiveImage key={image} src={image} alt="" cover variantWidth={320} className="w-full h-full" />
                            ) : (
                                <ImagePlus size={20} className="mx-auto" />
                            )}
                        </button>
                        {image && !uploading && (
                            <button
                                type="button"
                                onClick={() => setImage(undefined)}
                                title={t("tierList.removeImage")}
                                aria-label={t("tierList.removeImage")}
                                className="absolute -top-2 -right-2 p-1 rounded-full bg-neutral-800 text-white shadow hover:bg-red-600"
                            >
                                <X size={12} />
                            </button>
                        )}
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = "" }}
                        />
                    </div>
                    <div className="flex-1 min-w-0 space-y-3">
                        <div>
                            <label htmlFor="tier-card-title" className="block text-sm font-medium mb-1">{t("tierList.cardTitle")}</label>
                            <Input id="tier-card-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
                        </div>
                        <SelectField
                            aria-label={t("tierList.tier")}
                            value={tierId}
                            onChange={setTierId}
                            options={[
                                ...tiers.map((tier) => ({ value: tier.id, label: tier.name })),
                                { value: UNRANKED, label: t("tierList.unranked") },
                            ]}
                            className="text-sm rounded-xl"
                        />
                    </div>
                </div>
                <div>
                    <label htmlFor="tier-card-note" className="block text-sm font-medium mb-1">{t("tierList.cardNote")}</label>
                    <textarea
                        id="tier-card-note"
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-800 focus:outline-none focus:ring-2 focus:ring-primary/50"
                    />
                </div>
                <div className="flex justify-end gap-2">
                    {card && (
                        <Button type="button" variant="ghost" onClick={onDelete} className="mr-auto text-red-600 dark:text-red-400">
                            <Trash2 size={14} />
                            {t("actions.delete")}
                        </Button>
                    )}
                    <Button type="button" variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
                    <Button type="submit" disabled={!canSave}>{t("common.save")}</Button>
                </div>
            </form>
        </Modal>
    )
}

export default TierCardDialog
