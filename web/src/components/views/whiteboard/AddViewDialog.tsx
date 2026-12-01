import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Search, Map as MapIcon, CalendarDays } from 'lucide-react';
import * as Dialog from '@radix-ui/react-dialog';
import { createViewObject, getViews } from '@/api/view';
import { useToastStore } from '@/stores/toast';
import { View, ViewObject, WhiteboardViewRefData } from '@/types/view';
import { VIEW_REF_SIZE } from './ui';

interface AddViewDialogProps {
    workspaceId: string;
    viewId: string;
    /** Which kind of view to embed; null keeps the dialog closed. */
    viewType: 'map' | 'calendar' | null;
    /** World position of the click that opened the dialog (the card's centre). */
    position: { x: number; y: number };
    onOpenChange: (open: boolean) => void;
    onElementAdded?: (element: Pick<ViewObject, 'id' | 'type' | 'name' | 'data'>) => void;
}

/** Picks a map or calendar view of the workspace and places it on the board as a card. */
const AddViewDialog = ({ workspaceId, viewId, viewType, position, onOpenChange, onElementAdded }: AddViewDialogProps) => {
    const { t } = useTranslation();
    const { addToast } = useToastStore();
    const [searchQuery, setSearchQuery] = useState('');
    const isOpen = viewType !== null;

    const { data: views = [] } = useQuery({
        queryKey: ['views', workspaceId, viewType],
        queryFn: () => getViews(workspaceId, 1, 100, viewType!),
        enabled: isOpen,
    });

    const filtered = views.filter((v: View) => v.name?.toLowerCase().includes(searchQuery.trim().toLowerCase()));

    const addMutation = useMutation({
        mutationFn: async (view: View) => {
            const data: WhiteboardViewRefData = {
                position: { x: position.x - VIEW_REF_SIZE.width / 2, y: position.y - VIEW_REF_SIZE.height / 2 },
                viewId: view.id,
                viewType: view.type,
                width: VIEW_REF_SIZE.width,
                height: VIEW_REF_SIZE.height,
            };
            return createViewObject(workspaceId, viewId, {
                name: view.name,
                type: 'whiteboard_view',
                data: JSON.stringify(data),
            });
        },
        onSuccess: (obj) => {
            if (obj) onElementAdded?.({ id: obj.id, type: obj.type, name: obj.name, data: obj.data });
            onOpenChange(false);
            setSearchQuery('');
        },
        onError: () => {
            addToast({ title: t('views.objectCreatedError'), type: 'error' });
        },
    });

    const Icon = viewType === 'map' ? MapIcon : CalendarDays;
    const title = viewType === 'map' ? t('whiteboard.addMap') : t('whiteboard.addCalendar');

    return (
        <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-black/50 z-modal-backdrop" />
                <Dialog.Content className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-neutral-800 rounded-lg shadow-xl p-6 w-[90vw] max-w-[500px] max-h-[80vh] overflow-y-auto z-modal">
                    <Dialog.Title className="text-xl font-semibold mb-4">{title}</Dialog.Title>

                    <div className="mb-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" size={16} />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={t('whiteboard.searchViews')}
                                className="w-full pl-10 pr-4 py-2 rounded-lg border dark:border-neutral-600 bg-white dark:bg-neutral-800"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        {filtered.length > 0 ? (
                            filtered.map((view: View) => (
                                <button
                                    key={view.id}
                                    onClick={() => addMutation.mutate(view)}
                                    disabled={addMutation.isPending}
                                    className="flex w-full items-center gap-3 text-left p-3 border dark:border-neutral-600 rounded-lg hover:bg-gray-50 dark:hover:bg-neutral-700 disabled:opacity-50 transition-colors"
                                >
                                    <Icon size={16} className="shrink-0 text-primary" />
                                    <span className="truncate font-medium">{view.name}</span>
                                </button>
                            ))
                        ) : (
                            <p className="text-center text-muted-foreground py-8">
                                {searchQuery ? t('whiteboard.noResultsFound') : t('whiteboard.noViews')}
                            </p>
                        )}
                    </div>

                    <div className="mt-6 flex justify-end">
                        <Dialog.Close asChild>
                            <button className="px-4 py-2 border dark:border-neutral-600 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors">
                                {t('common.cancel')}
                            </button>
                        </Dialog.Close>
                    </div>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
};

export default AddViewDialog;
