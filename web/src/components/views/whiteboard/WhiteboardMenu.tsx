import { ReactNode } from 'react';
import { DropdownMenu } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileCode2, ImageDown, Keyboard, Magnet, Maximize, Menu, Trash2 } from 'lucide-react';
import Tooltip from '@/components/tooltip/Tooltip';
import { ISLAND, ISLAND_BTN } from './ui';
import { MENU_ITEM, MENU_KBD } from './menu';

interface WhiteboardMenuProps {
    canEdit: boolean;
    isEmpty: boolean;
    snapping: boolean;
    onToggleSnapping: () => void;
    onFit: () => void;
    onExport: (as: 'png' | 'svg' | 'clipboard') => void;
    onShortcuts: () => void;
    onClear: () => void;
}

const Separator = () => <DropdownMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-700" />;

/** Main menu, in the top-left corner. */
const WhiteboardMenu = ({ canEdit, isEmpty, snapping, onToggleSnapping, onFit, onExport, onShortcuts, onClear }: WhiteboardMenuProps) => {
    const { t } = useTranslation();

    const item = (icon: ReactNode, label: string, onSelect: () => void, opts: { keys?: string; disabled?: boolean } = {}) => (
        <DropdownMenu.Item className={MENU_ITEM} onSelect={onSelect} disabled={opts.disabled}>
            {icon}
            <span className="flex-1">{label}</span>
            {opts.keys && <kbd className={MENU_KBD}>{opts.keys}</kbd>}
        </DropdownMenu.Item>
    );

    return (
        <DropdownMenu.Root>
            <Tooltip text={t('whiteboard.menu')} side="right">
                <DropdownMenu.Trigger asChild>
                    <button
                        type="button"
                        aria-label={t('whiteboard.menu')}
                        className={`absolute left-3 top-3 z-50 ${ISLAND} ${ISLAND_BTN} data-[state=open]:bg-primary-light`}
                    >
                        <Menu size={17} strokeWidth={1.75} />
                    </button>
                </DropdownMenu.Trigger>
            </Tooltip>
            <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" sideOffset={8} className={`${ISLAND} z-popover min-w-[14rem] p-1.5 text-sm`}>
                    {item(<Maximize size={15} />, t('whiteboard.fitToScreen'), onFit, { keys: 'Shift 1' })}
                    {item(<ImageDown size={15} />, t('whiteboard.exportPng'), () => onExport('png'), { disabled: isEmpty })}
                    {item(<FileCode2 size={15} />, t('whiteboard.exportSvg'), () => onExport('svg'), { disabled: isEmpty })}
                    {item(<Copy size={15} />, t('whiteboard.copyAsPng'), () => onExport('clipboard'), { disabled: isEmpty })}
                    <Separator />
                    <DropdownMenu.CheckboxItem
                        className={MENU_ITEM}
                        checked={snapping}
                        onCheckedChange={onToggleSnapping}
                        onSelect={(e) => e.preventDefault()}
                    >
                        <Magnet size={15} />
                        <span className="flex-1">{t('whiteboard.snapToObjects')}</span>
                        <DropdownMenu.ItemIndicator><Check size={14} /></DropdownMenu.ItemIndicator>
                    </DropdownMenu.CheckboxItem>
                    {item(<Keyboard size={15} />, t('whiteboard.shortcuts'), onShortcuts, { keys: '?' })}
                    <Separator />
                    <DropdownMenu.Item
                        className={`${MENU_ITEM} text-red-600 data-[highlighted]:bg-red-50 dark:text-red-400 dark:data-[highlighted]:bg-red-900/30`}
                        onSelect={onClear}
                        disabled={!canEdit || isEmpty}
                    >
                        <Trash2 size={15} />
                        <span className="flex-1">{t('whiteboard.clear')}</span>
                    </DropdownMenu.Item>
                </DropdownMenu.Content>
            </DropdownMenu.Portal>
        </DropdownMenu.Root>
    );
};

export default WhiteboardMenu;
