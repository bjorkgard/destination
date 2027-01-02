import { X } from 'lucide-react';
import { createContext, use } from 'react';
import type { ReactNode, Ref } from 'react';
import { TactileButton } from '@/components/table/tactile-button';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { Place } from '../lib/choices';
import { SlipTime } from './time';

/** The page moves the focus here when something is picked. */
export const SLIP_TITLE_ID = 'slip-title';

/** What every button that sends a move needs. */
export type Sender = {
    /** The place that is being sent. Null while nothing is. */
    sending: Place | null;
    onSend: (place: Place) => void;
};

/** Whether nothing on the slip can be pressed, since the match cannot be reached any more. */
export const IsLockedContext = createContext(false);

/** The colours of what lies on the slip. It is the same slip in both appearances, so they do not follow the theme, and neither do its radio buttons. */
const SLIP_COLOURS =
    'scheme-light text-key [--guide-pointer:var(--color-enamel)] [--color-ink:var(--color-key)] [--color-ink-soft:var(--color-game-muted)] [--color-line:var(--color-key)] [--color-sheet-soft:var(--color-game-tint)] [--focus-gap:var(--color-card-stock)]';

/** The same on a dark card. What lies on its buttons keeps its own colours. */
const DARK_COLOURS =
    'bg-card-stock text-white [--color-card-stock:var(--color-card-epidemic)] [--color-ink:var(--color-white)] [--color-ink-soft:var(--color-epidemic-soft)] [--color-sheet-soft:var(--color-epidemic-tint)] [--focus-gap:var(--color-card-stock)]';

/** The one paper on which a message, a slip or both lie, the message on top. As high as section 3 of table-design.md lets it be. */
export function SlipPaper({
    ref,
    isTall,
    children,
}: {
    ref?: Ref<HTMLDivElement>;
    /** The list of actions and the slip when the match begins are higher than the others. */
    isTall: boolean;
    children: ReactNode;
}) {
    return (
        <div
            ref={ref}
            data-slip=""
            data-part="slip"
            className={cn(
                'flex min-h-0 flex-col overflow-hidden rounded-sheet bg-card-stock text-small/4.5 shadow-above @max-[21.25rem]/table:max-h-none! forced-colors:border',
                // On a high phone or tablet the rows need no scrolling under the actions that are taken.
                isTall
                    ? [
                          'max-h-[max(15rem,var(--match-height,100dvh)-27.5rem)]',
                          // Under the strip of the guide it gets what the other rows leave, so that the page does not scroll.
                          'four-fevers-side:four-fevers-guide:max-h-[calc(var(--match-height)-4.75rem)] four-fevers-wide:four-fevers-guide:max-h-[calc(var(--match-height)-29.125rem)]',
                      ]
                    : 'max-h-54',
                SLIP_COLOURS,
            )}
        >
            {children}
        </div>
    );
}

/** The title and what it means, the choices, the buttons, and the cross that is last for the keyboard. */
export function SlipContent({
    title,
    text,
    children,
    buttons,
    onClose,
    onOpenCities,
    isDark = false,
}: {
    title: string;
    text?: ReactNode;
    children?: ReactNode;
    buttons?: ReactNode;
    /** Lets go of the choice, or folds the slip. Without it the slip stays. */
    onClose?: () => void;
    /** For a slip that asks for a city: on a phone on its side the button of the board is gone. */
    onOpenCities?: () => void;
    /** For a slip that is a dark card. */
    isDark?: boolean;
}) {
    const isLocked = use(IsLockedContext);

    return (
        <section
            data-lamp="slip"
            data-dark={isDark ? '' : undefined}
            aria-labelledby={SLIP_TITLE_ID}
            className={cn(
                'relative flex min-h-0 flex-col gap-1 p-2 four-fevers-wide:min-[89.6875rem]:px-3',
                isDark && DARK_COLOURS,
            )}
        >
            <div
                className={cn(
                    'flex min-h-7 shrink-0 flex-col justify-center',
                    onClose && 'min-h-9 pe-10',
                    onOpenCities && 'four-fevers-side:pe-30',
                )}
            >
                {/* A thin ring is enough on the paper. The table's own would lie over the price under the title. */}
                <div className="flex items-start gap-2">
                    <h2
                        id={SLIP_TITLE_ID}
                        tabIndex={-1}
                        className="min-w-0 flex-1 rounded-sheet text-label/5 font-semibold outline-offset-1 outline-current focus:outline-none focus-visible:outline-2 focus-visible:outline-solid"
                    >
                        {title}
                    </h2>
                    <SlipTime />
                </div>
                {text !== undefined && <div>{text}</div>}
            </div>
            {children && (
                // Room for the focus ring of what lies at the edge.
                <div className="-mx-2 -my-1 min-h-0 overflow-y-auto px-2 py-1">
                    {children}
                </div>
            )}
            {!isLocked && buttons && (
                // Room for the mark of the guide under the text.
                <div className="flex shrink-0 flex-wrap gap-2 has-data-guide-pointer:mt-1.5">
                    {buttons}
                </div>
            )}
            {!isLocked && onOpenCities && (
                <TactileButton
                    variant="white"
                    onClick={onOpenCities}
                    className="absolute end-12 top-1 hidden min-h-11 px-2 four-fevers-side:inline-flex"
                >
                    {t('Cities')}
                </TactileButton>
            )}
            {!isLocked && onClose && (
                <button
                    type="button"
                    data-close=""
                    onClick={onClose}
                    // The slip cuts what lies outside it, so the mark of the guide lies inside.
                    className="absolute end-0 top-0 grid size-11 cursor-pointer place-items-center rounded-sheet outline-none [--guide-pointer-gap:-9px] hover:bg-sheet-soft focus-visible:focus-table-inset"
                >
                    <X className="size-5" aria-hidden />
                    <span className="sr-only">{t('Close')}</span>
                </button>
            )}
        </section>
    );
}

/** Named after what it does. It waits while something is left to choose, or while a move is being sent. */
export function MoveButton({
    place,
    sender: { sending, onSend },
    variant,
    children,
}: {
    place: Place | null;
    sender: Sender;
    variant?: 'blue' | 'white';
    children: ReactNode;
}) {
    return (
        <SlipButton
            data-place={place}
            variant={variant}
            isBusy={place !== null && place === sending}
            isDisabled={place === null || sending !== null}
            onClick={() => place !== null && onSend(place)}
        >
            {children}
        </SlipButton>
    );
}

export function SlipButton({
    variant,
    isBusy = false,
    isDisabled = false,
    onClick,
    children,
    ...props
}: {
    variant?: 'blue' | 'white';
    isBusy?: boolean;
    isDisabled?: boolean;
    onClick: () => void;
    children: ReactNode;
}) {
    return (
        <TactileButton
            variant={variant}
            isBusy={isBusy}
            isDisabled={isDisabled && !isBusy}
            onClick={onClick}
            // Never narrower than its longest word. What does not fit beside the others takes a new row.
            className="min-h-11 min-w-min flex-1 px-3 py-1.5"
            {...props}
        >
            {children}
        </TactileButton>
    );
}
