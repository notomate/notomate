import { ReactNode } from 'react';
import { ContextMenu } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import type { useActions } from './hooks/useActions';
import { ISLAND } from './ui';
import { MENU_ITEM, MENU_KBD } from './menu';

interface WhiteboardContextMenuProps {
    /** The canvas; right-clicking or holding it opens the menu. */
    children: ReactNode;
    disabled: boolean;
    onOpenChange: (open: boolean) => void;
    selection: { count: number; locked: boolean; canGroup: boolean; canUngroup: boolean; canEditText: boolean } | null;
    actions: ReturnType<typeof useActions>;
    onPaste: () => void;
    onEditText: () => void;
    onCopyPng: () => void;
    onFit: () => void;
}

const Separator = () => <ContextMenu.Separator className="my-1 h-px bg-neutral-200 dark:bg-neutral-700" />;

/** What can be done to the selection, or to the board when nothing is selected. */
const WhiteboardContextMenu = ({
    children, disabled, onOpenChange, selection, actions, onPaste, onEditText, onCopyPng, onFit,
}: WhiteboardContextMenuProps) => {
    const { t } = useTranslation();

    const item = (label: string, onSelect: () => void, keys?: string, extra: { disabled?: boolean; danger?: boolean } = {}) => (
        <ContextMenu.Item
            className={`${MENU_ITEM} ${extra.danger ? 'text-red-600 data-[highlighted]:bg-red-50 dark:text-red-400 dark:data-[highlighted]:bg-red-900/30' : ''}`}
            onSelect={onSelect}
            disabled={extra.disabled}
        >
            <span className="flex-1">{label}</span>
            {keys && <kbd className={MENU_KBD}>{keys}</kbd>}
        </ContextMenu.Item>
    );

    return (
        <ContextMenu.Root onOpenChange={onOpenChange}>
            <ContextMenu.Trigger asChild disabled={disabled}>{children}</ContextMenu.Trigger>
            <ContextMenu.Portal>
                <ContextMenu.Content
                    collisionPadding={8}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    className={`${ISLAND} z-popover max-h-[var(--radix-context-menu-content-available-height)] min-w-[9rem] max-w-[var(--radix-context-menu-content-available-width)] overflow-y-auto [@media(hover:hover)]:min-w-[13rem] p-1.5 text-sm`}
                >
                    {!selection ? (
                        <>
                            {item(t('whiteboard.paste'), onPaste, 'Ctrl V')}
                            {item(t('whiteboard.selectAll'), actions.selectAll, 'Ctrl A')}
                            <Separator />
                            {item(t('whiteboard.fitToScreen'), onFit, 'Shift 1')}
                        </>
                    ) : selection.locked ? (
                        item(t('whiteboard.unlock'), actions.toggleLock, 'Ctrl Shift L')
                    ) : (
                        <>
                            {selection.canEditText && <>{item(t('whiteboard.editText'), onEditText, 'Enter')}<Separator /></>}
                            {item(t('whiteboard.cut'), () => { copyText(actions.cut()); }, 'Ctrl X')}
                            {item(t('whiteboard.copy'), () => { copyText(actions.copy()); }, 'Ctrl C')}
                            {item(t('whiteboard.paste'), onPaste, 'Ctrl V')}
                            {item(t('whiteboard.duplicate'), actions.duplicate, 'Ctrl D')}
                            {item(t('whiteboard.copyAsPng'), onCopyPng)}
                            <Separator />
                            {item(t('whiteboard.copyStyle'), actions.copyStyle, 'Ctrl Alt C')}
                            {item(t('whiteboard.pasteStyle'), actions.pasteStyle, 'Ctrl Alt V', { disabled: !actions.canPasteStyle() })}
                            <Separator />
                            {item(t('whiteboard.bringForward'), () => actions.order('forward'), 'Ctrl ]')}
                            {item(t('whiteboard.sendBackward'), () => actions.order('backward'), 'Ctrl [')}
                            {item(t('whiteboard.bringToFront'), () => actions.order('front'), 'Ctrl Shift ]')}
                            {item(t('whiteboard.sendToBack'), () => actions.order('back'), 'Ctrl Shift [')}
                            <Separator />
                            {selection.canGroup && item(t('whiteboard.group'), actions.group, 'Ctrl G')}
                            {selection.canUngroup && item(t('whiteboard.ungroup'), actions.ungroup, 'Ctrl Shift G')}
                            {item(t('whiteboard.lock'), actions.toggleLock, 'Ctrl Shift L')}
                            {item(t('whiteboard.delete'), actions.remove, 'Del', { danger: true })}
                        </>
                    )}
                </ContextMenu.Content>
            </ContextMenu.Portal>
        </ContextMenu.Root>
    );
};

/** Puts copied objects on the system clipboard too, so they paste into another board or tab. */
const copyText = (text: string | null) => {
    if (text) navigator.clipboard?.writeText(text).catch(() => undefined);
};

export default WhiteboardContextMenu;
