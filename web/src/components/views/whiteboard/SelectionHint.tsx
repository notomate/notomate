import { useTranslation } from 'react-i18next';

interface SelectionHintProps {
    count: number;
    canGroup: boolean;
    canUngroup: boolean;
    onGroup: () => void;
    onUngroup: () => void;
    /** Single-column layout: rendered inline in the bottom dock, without the delete hint. */
    compact?: boolean;
}

const Sep = () => <span className="text-neutral-300 dark:text-neutral-600">|</span>;

/** Bottom-right strip: how many objects are selected, how to delete them, group / ungroup. */
const SelectionHint = ({ count, canGroup, canUngroup, onGroup, onUngroup, compact = false }: SelectionHintProps) => {
    const { t } = useTranslation();
    if (count === 0) return null;

    return (
        <div className={`${compact ? 'min-w-0' : 'absolute bottom-3 right-3 z-50'} flex items-center gap-2 rounded-lg border border-neutral-200 bg-white/90 px-3 py-1.5 text-xs text-neutral-500 shadow dark:border-neutral-700 dark:bg-neutral-800/90 dark:text-neutral-400`}>
            <span>{t('whiteboard.selectedCount', { count })}</span>
            {!compact && (
                <>
                    <Sep />
                    <span>{t('whiteboard.deleteHint')}</span>
                </>
            )}
            {canGroup && (
                <>
                    <Sep />
                    <button type="button" onClick={onGroup} title="Ctrl+G" className="font-medium transition-colors hover:text-primary">
                        {t('whiteboard.group')}
                    </button>
                </>
            )}
            {canUngroup && (
                <>
                    <Sep />
                    <button type="button" onClick={onUngroup} title="Ctrl+Shift+G" className="font-medium transition-colors hover:text-primary">
                        {t('whiteboard.ungroup')}
                    </button>
                </>
            )}
        </div>
    );
};

export default SelectionHint;
