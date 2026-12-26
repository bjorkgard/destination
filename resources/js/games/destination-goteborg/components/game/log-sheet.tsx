import {
    SheetDialog,
    SheetDialogContent,
} from '@/components/table/sheet-dialog';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { describeEvent } from '@/lib/game';
import { t } from '@/lib/i18n';
import type { GameData, GameMap, Rules } from '@/types/game';
import { statusText } from './status-line';

type Position = {
    game: GameData;
    map: GameMap;
    rules: Rules;
    /** As for the StatusLine. */
    deadline: number | null;
    isSending: boolean;
};

/** What happened since the person's last move. Opened from the menu. */
export function LogSheet({
    isOpen,
    onClose,
    onSelectRoute,
    onCloseAutoFocus,
    ...position
}: Position & {
    isOpen: boolean;
    onClose: () => void;
    /** Shows a claimed route. The sheet closes. */
    onSelectRoute: (routeId: string) => void;
    onCloseAutoFocus: (event: Event) => void;
}) {
    const { game, map, rules } = position;
    const listed = game.events.flatMap((event) => {
        const text = describeEvent(event, game, map, rules);

        return text === null ? [] : [{ event, text }];
    });

    return (
        <SheetDialog open={isOpen} onOpenChange={onClose}>
            <SheetDialogContent
                title={t('Since your last move')}
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <SecondLine {...position} />
                {listed.length === 0 ? (
                    <p className="text-body">
                        {t('Nothing has happened yet.')}
                    </p>
                ) : (
                    <ol className="-mx-2 flex flex-col text-body">
                        {listed.map(({ event, text }) => (
                            <li key={event.sequence}>
                                {event.type === 'route_claimed' ? (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onClose();
                                            onSelectRoute(event.data.routeId);
                                        }}
                                        className="min-h-11 w-full cursor-pointer rounded-sheet px-2 py-1.5 text-start text-link underline underline-offset-4 outline-none hover:bg-sheet-soft focus-visible:focus-table-inset"
                                    >
                                        {text}
                                    </button>
                                ) : (
                                    <p className="px-2 py-1.5">{text}</p>
                                )}
                            </li>
                        ))}
                    </ol>
                )}
            </SheetDialogContent>
        </SheetDialog>
    );
}

/** On a phone on its side the status line has no room for it. Apart from the list, which need not be drawn every second. */
function SecondLine({ deadline, ...position }: Position) {
    const secondsLeft = useSecondsLeft(deadline);

    return (
        <p className="hidden text-label table-side:block">
            {statusText({ ...position, secondsLeft }).line}
        </p>
    );
}
