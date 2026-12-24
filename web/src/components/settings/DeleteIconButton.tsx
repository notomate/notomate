import { Trash2 } from "lucide-react"

interface DeleteIconButtonProps {
    label: string
    onClick: () => void
    disabled?: boolean
}

const DeleteIconButton = ({ label, onClick, disabled }: DeleteIconButtonProps) => (
    <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        title={label}
        aria-label={label}
        className="shrink-0 p-2.5 rounded-lg text-neutral-500 dark:text-neutral-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-900/20 focus-visible:ring-2 focus-visible:ring-primary/50 transition-colors disabled:opacity-50"
    >
        <Trash2 size={16} />
    </button>
)

export default DeleteIconButton
