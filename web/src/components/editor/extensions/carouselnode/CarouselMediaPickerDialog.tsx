import { FC, useState, useEffect, useRef } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Search, Loader2, Image as ImageIcon, Video as VideoIcon, Music, Check, Upload, X } from "lucide-react"
import { useTranslation } from "react-i18next"
import { FileInfo } from "@/api/file"
import { PendingUploads } from "@/components/upload/PendingUploads"
import useUploadComplete from "@/hooks/use-upload-complete"
import usePagedFiles from "@/hooks/use-paged-files"
import { CarouselItem } from "./types"
import ProgressiveImage from "@/components/image/ProgressiveImage"

interface CarouselMediaPickerDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    workspaceId: string
    listFiles: (workspaceId: string, query?: string, ext?: string, pageSize?: number, pageNumber?: number) => Promise<{ files: FileInfo[] }>
    onAdd: (items: CarouselItem[]) => void
    onUpload?: (file: File, onProgress?: (p: number) => void) => Promise<{ src: string; name: string }>
}

type MediaType = CarouselItem['type']

// .ogg counts as audio, its usual content; .ogv is the video one.
const MEDIA_EXTS: Record<MediaType, string[]> = {
    image: ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'],
    video: ['.mp4', '.webm', '.ogv', '.mov', '.avi', '.mkv'],
    audio: ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.wma'],
}
const MEDIA_TYPES = Object.keys(MEDIA_EXTS) as MediaType[]

const getMediaType = (filename: string): MediaType | null => {
    const ext = '.' + (filename.split('.').pop()?.toLowerCase() ?? '')
    return MEDIA_TYPES.find(type => MEDIA_EXTS[type].includes(ext)) ?? null
}

const isMediaFile = (file: FileInfo) => getMediaType(file.name) !== null

const CarouselMediaPickerDialog: FC<CarouselMediaPickerDialogProps> = ({
    open, onOpenChange, workspaceId, listFiles, onAdd, onUpload,
}) => {
    const { t } = useTranslation()
    const [searchQuery, setSearchQuery] = useState("")
    const [debouncedQuery, setDebouncedQuery] = useState("")
    // Keyed by file id; keeps the FileInfo so picks survive a search or filter
    // change that drops them from the current list.
    const [selected, setSelected] = useState<Map<string, FileInfo>>(new Map())
    const [filter, setFilter] = useState<'all' | MediaType>('all')
    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedQuery(searchQuery), 300)
        return () => clearTimeout(timer)
    }, [searchQuery])

    const exts = (filter === 'all' ? MEDIA_TYPES : [filter]).flatMap(type => MEDIA_EXTS[type]).join(',')
    const { files, isLoading, isLoadingMore, refresh, scrollRef, sentinelRef } = usePagedFiles({
        open, workspaceId, listFiles, query: debouncedQuery, ext: exts, include: isMediaFile,
    })

    useEffect(() => {
        if (!open) setSelected(new Map())
    }, [open])

    const toggleSelect = (file: FileInfo) => {
        setSelected(prev => {
            const next = new Map(prev)
            if (next.has(file.id)) next.delete(file.id)
            else next.set(file.id, file)
            return next
        })
    }

    const handleAdd = () => {
        const items = Array.from(selected.values())
            .map(f => ({
                src: `/api/v1/workspaces/${workspaceId}/files/${f.name}`,
                name: f.original_name,
                type: getMediaType(f.name) as MediaType,
            }))
        onAdd(items)
        onOpenChange(false)
    }

    // Uploads run in the global upload store: they keep going (and stay
    // visible in the upload panel) after this dialog closes.
    const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const uploadedFiles = Array.from(e.target.files || [])
        if (inputRef.current) inputRef.current.value = ''
        if (!uploadedFiles.length || !onUpload) return
        uploadedFiles.forEach(f => { onUpload(f).catch(() => {}) })
    }

    useUploadComplete(workspaceId, open, refresh)

    const getFileUrl = (fileName: string) => `/api/v1/workspaces/${workspaceId}/files/${fileName}`

    return (
        <Dialog.Root open={open} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-black/50 z-modal-backdrop" />
                <Dialog.Content
                    className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-neutral-800 rounded-lg shadow-xl p-4 sm:p-6 w-[90vw] max-w-[800px] z-modal h-[85vh] max-h-[760px] flex flex-col"
                    onPointerDownOutside={(e) => e.preventDefault()}
                >
                    <div className="flex shrink-0 items-center justify-between gap-2 mb-4">
                        <Dialog.Title className="text-xl font-semibold">{t('editor.carousel.addMediaToCarousel')}</Dialog.Title>
                        <Dialog.Close className="shrink-0 p-1 rounded hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors">
                            <X size={16} />
                        </Dialog.Close>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2 mb-4">
                        <div className="flex w-full shrink-0 rounded-lg border dark:border-neutral-600 overflow-hidden text-sm sm:w-auto">
                            {(['all', ...MEDIA_TYPES] as const).map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => setFilter(f)}
                                    className={`flex-1 whitespace-nowrap px-3 py-1.5 transition-colors sm:flex-none ${filter === f ? 'bg-blue-500 text-white' : 'hover:bg-gray-100 dark:hover:bg-neutral-800 text-gray-700 dark:text-gray-300'}`}
                                >
                                    {t(`editor.carousel.filter.${f}`)}
                                </button>
                            ))}
                        </div>
                        <div className="relative min-w-0 flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder={t('editor.carousel.searchFiles')}
                                className="w-full pl-10 pr-4 py-2 rounded-lg border dark:border-neutral-600 bg-white dark:bg-neutral-800 text-sm"
                            />
                        </div>
                        {onUpload && (
                            <button
                                type="button"
                                onClick={() => inputRef.current?.click()}
                                className="flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 text-sm rounded-lg border dark:border-neutral-600 hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors text-gray-700 dark:text-gray-300 disabled:opacity-50"
                            >
                                <Upload size={14} />
                                {t('editor.carousel.upload')}
                            </button>
                        )}
                    </div>

                    <PendingUploads workspaceId={workspaceId} className="mb-4 max-h-40 shrink-0 overflow-y-auto divide-y divide-gray-100 dark:divide-neutral-700" />

                    <div ref={scrollRef} className="flex-1 overflow-y-auto min-h-0">
                        {isLoading ? (
                            <div className="flex h-full items-center justify-center">
                                <Loader2 className="animate-spin" size={32} />
                            </div>
                        ) : files.length > 0 ? (
                            <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                                {files.map(file => {
                                    const type = getMediaType(file.name)
                                    const isSelected = selected.has(file.id)
                                    return (
                                        <button
                                            key={file.id}
                                            type="button"
                                            onClick={() => toggleSelect(file)}
                                            className={`relative rounded-lg overflow-hidden border-2 transition-colors group ${isSelected ? 'border-neutral-500 dark:border-neutral-300' : 'border-transparent hover:border-neutral-300 dark:hover:border-neutral-500'}`}
                                        >
                                            {type === 'image' ? (
                                                <ProgressiveImage
                                                    cover
                                                    variantWidth={320}
                                                    src={getFileUrl(file.name)}
                                                    alt={file.original_name}
                                                    className="w-full aspect-square"
                                                />
                                            ) : type === 'audio' ? (
                                                <div className="w-full aspect-square bg-gray-100 dark:bg-neutral-700 flex flex-col items-center justify-center gap-2 p-2 text-gray-700 dark:text-gray-300">
                                                    <Music size={24} className="shrink-0" />
                                                    <span dir="auto" className="line-clamp-2 max-w-full break-all text-xs">{file.original_name}</span>
                                                </div>
                                            ) : (
                                                <div className="w-full aspect-square bg-gray-100 dark:bg-neutral-700 flex items-center justify-center relative overflow-hidden">
                                                    <video
                                                        src={getFileUrl(file.name)}
                                                        className="absolute inset-0 w-full h-full object-cover"
                                                        preload="metadata"
                                                    />
                                                    <VideoIcon size={24} className="text-white relative z-10 drop-shadow" />
                                                </div>
                                            )}
                                            {isSelected && (
                                                <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-neutral-700 flex items-center justify-center shadow">
                                                    <Check size={12} className="text-white" />
                                                </div>
                                            )}
                                            <div className="absolute bottom-0 left-0 right-0 bg-black/50 px-2 py-1 text-xs text-white truncate opacity-0 group-hover:opacity-100 transition-opacity">
                                                {file.original_name}
                                            </div>
                                        </button>
                                    )
                                })}
                                <div ref={sentinelRef} className="col-span-full h-px" />
                                {isLoadingMore && (
                                    <div className="col-span-full flex justify-center py-4">
                                        <Loader2 className="animate-spin text-muted-foreground" size={20} />
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                                <ImageIcon size={48} className="mb-4" />
                                <p>{t('editor.carousel.noMediaFiles')}</p>
                            </div>
                        )}
                    </div>

                    <div className="mt-4 flex shrink-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t dark:border-neutral-700 pt-4">
                        <span className="text-sm text-muted-foreground">
                            {selected.size > 0 ? t('editor.carousel.selectedCount', { count: selected.size }) : t('editor.carousel.selectFilesToAdd')}
                        </span>
                        <div className="flex shrink-0 flex-wrap justify-end gap-2">
                            <Dialog.Close asChild>
                                <button type="button" className="shrink-0 whitespace-nowrap px-4 py-2 text-sm border dark:border-neutral-600 rounded-lg hover:bg-gray-100 dark:hover:bg-neutral-800 transition-colors">
                                    {t('common.cancel')}
                                </button>
                            </Dialog.Close>
                            <button
                                type="button"
                                onClick={handleAdd}
                                disabled={selected.size === 0}
                                className="shrink-0 whitespace-nowrap px-4 py-2 text-sm bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                            >
                                {selected.size > 0 ? t('editor.carousel.addCount', { count: selected.size }) : t('editor.carousel.add')}
                            </button>
                        </div>
                    </div>

                    <input
                        ref={inputRef}
                        type="file"
                        multiple
                        accept="image/*,video/*,audio/*"
                        className="hidden"
                        aria-label="upload media"
                        onChange={handleUpload}
                    />
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    )
}

export default CarouselMediaPickerDialog
