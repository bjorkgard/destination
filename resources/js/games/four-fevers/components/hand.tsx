import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { MARK } from '@/components/table/marks';
import { t } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { playableEvents } from '../lib/choices';
import {
    cardName,
    feverName,
    feverOf,
    isEventCard,
    roleName,
} from '../lib/names';
import { FEVERS } from '../types';
import type { Fever, Table } from '../types';
import { CardDrawing, CityPicture, PICTURE_ONLY } from './card-picture';
import { EventShape, FeverShape, feverColor } from './fever';
import { Pawn } from './pawn';
import { RoleSymbol } from './role-symbol';
import { Shade } from './shade';
import { useArrowKeys } from './use-arrow-keys';

/** Where there is room for the role card. */
const LARGE_ONLY = 'hidden four-fevers-tablet:grid four-fevers-wide:grid';
const SMALL_ONLY = 'four-fevers-tablet:hidden four-fevers-wide:hidden';

/** The picture on a card in the hand, where the cards lie side by side. Its lower edge is that of the window, and 12 px of the card lie under that. */
const IN_HAND =
    'mx-1 mt-1 mb-4 hidden min-h-0 flex-1 four-fevers-wide:min-[89.6875rem]:block';

type HeldCard = {
    card: string;
    /** Null for an event. */
    fever: Fever | null;
    isStored: boolean;
    isPlayable: boolean;
    isOwnCity: boolean;
};

/**
 * The role card and the cards, by fever and the events last. On a phone no role card lies here, so the event that is
 * stored on it lies last in the hand.
 */
export function Hand({
    table: { match, map, rules },
    chosen,
    isShaded,
    onPress,
    onOpenRole,
}: {
    table: Table;
    /** The cards that are picked. */
    chosen: string[];
    /** All cards but the chosen ones lie in the shade. */
    isShaded: boolean;
    onPress: (card: string) => void;
    onOpenRole: () => void;
}) {
    const keys = useArrowKeys<HTMLElement>();
    const { role, cards, storedEvent, cityId } = match.seats[match.seat];
    const playable = playableEvents(match);
    const describe = (card: string, isStored = false): HeldCard => ({
        card,
        fever: feverOf(card, match, map),
        isStored,
        isPlayable: isEventCard(card) && playable.includes(card),
        isOwnCity: card === cityId,
    });
    const placeOfFever = ({ fever }: HeldCard) =>
        fever === null ? FEVERS.length : FEVERS.indexOf(fever);
    const held = cards
        .map((card) => describe(card))
        .toSorted((a, b) => placeOfFever(a) - placeOfFever(b));
    const stored = storedEvent === null ? null : describe(storedEvent, true);
    const draw = (
        one: HeldCard,
        {
            isOnRoleCard = false,
            picture,
        }: { isOnRoleCard?: boolean; picture?: ReactNode } = {},
    ) => (
        <Card
            {...one}
            name={cardName(one.card, map)}
            picture={picture}
            isOnRoleCard={isOnRoleCard}
            isChosen={chosen.includes(one.card)}
            isShaded={isShaded}
            onPress={() => onPress(one.card)}
        />
    );
    const pictureOf = ({ card, fever }: HeldCard) => {
        if (isEventCard(card)) {
            return <CardDrawing name={card} map={map} className={IN_HAND} />;
        }

        const city = map.cities.find(({ id }) => id === card);

        return (
            city !== undefined &&
            fever !== null && (
                <CityPicture
                    city={city}
                    fever={fever}
                    map={map}
                    className={cn(IN_HAND, PICTURE_ONLY)}
                />
            )
        );
    };
    const smallCount = held.length + (stored === null ? 0 : 1);

    return (
        <section
            aria-label={t('Your cards (:count of :limit)', {
                count: cards.length,
                limit: rules.handLimit,
            })}
            {...keys}
            className="flex min-w-0 four-fevers-tablet:gap-3 four-fevers-wide:gap-4"
        >
            <div
                data-part="role"
                data-lamp="role-card"
                className={cn(
                    LARGE_ONLY,
                    'relative h-31 w-28 shrink-0 grid-cols-[minmax(0,1fr)] grid-rows-[1fr_auto] rounded-piece bg-card-stock text-key shadow-rest forced-colors:border',
                )}
            >
                <button
                    type="button"
                    aria-label={t('Your role: :role', {
                        role: roleName(role),
                    })}
                    onClick={onOpenRole}
                    className="flex cursor-pointer flex-col rounded-piece text-start outline-none focus-visible:z-1 focus-visible:focus-table"
                >
                    <span className="flex h-6.5 w-full items-center gap-1.5 rounded-t-piece bg-[#e4e6e8] px-1.5 text-small font-semibold">
                        <Pawn seat={match.seat} className="size-3.5" />
                        <RoleSymbol role={role} className="size-3.5" />
                        {t('Your role')}
                    </span>
                    <span className="px-1.5 pt-1.5 text-label/4.5 font-semibold">
                        {roleName(role)}
                    </span>
                    {stored === null && (
                        <CardDrawing
                            name={role}
                            map={map}
                            className="mx-1 mb-1 min-h-0 w-26 flex-1"
                        />
                    )}
                </button>
                {stored && (
                    <div className="grid h-12 p-0.5">
                        {draw(stored, { isOnRoleCard: true })}
                    </div>
                )}
                <Shade isShaded={isShaded} />
            </div>
            <ul
                data-part="cards"
                data-lamp="hand"
                className={cn(
                    'grid min-w-0 flex-1 gap-1',
                    smallCount === 9
                        ? 'auto-rows-[2.75rem] grid-cols-3'
                        : smallCount > 9
                          ? 'auto-rows-[2.75rem] grid-cols-4'
                          : 'auto-rows-[3rem] grid-cols-4',
                    'min-h-25 content-start',
                    '@max-[21.25rem]/table:min-h-51 @max-[21.25rem]/table:auto-rows-[3rem] @max-[21.25rem]/table:grid-cols-2',
                    // Ten cards have a part of the fourth row at the lower edge of the window, to show that there are more.
                    'four-fevers-side:auto-rows-[2.75rem] four-fevers-side:grid-cols-3',
                    smallCount > 9
                        ? 'four-fevers-side:h-38 four-fevers-side:overflow-y-auto'
                        : // The guide never has more than two rows, and the board needs the height.
                          'four-fevers-side:mb-2 four-fevers-side:h-35 four-fevers-side:four-fevers-guide:h-23 four-fevers-side:four-fevers-guide:min-h-0',
                    'four-fevers-tablet:h-31 four-fevers-tablet:auto-rows-[3.6875rem] four-fevers-tablet:gap-1.5 four-fevers-wide:h-31 four-fevers-wide:auto-rows-[3.6875rem] four-fevers-wide:gap-1.5',
                    held.length > 8
                        ? 'four-fevers-tablet:grid-cols-5 four-fevers-wide:grid-cols-5'
                        : [
                              'four-fevers-tablet:grid-cols-4 four-fevers-wide:grid-cols-4',
                              // Side by side, cut by the lower edge. What rises out of the hand still shows.
                              'four-fevers-wide:min-[89.6875rem]:flex four-fevers-wide:min-[89.6875rem]:gap-0 four-fevers-wide:min-[89.6875rem]:[clip-path:inset(-20px_-20px_0)]',
                          ],
                )}
            >
                {smallCount === 0 && (
                    <li className="col-span-full self-center text-small text-ink-soft">
                        {t('No cards')}
                    </li>
                )}
                {held.map((one, index) => (
                    <li
                        key={one.card}
                        className={cn(
                            '@container min-w-0 focus-within:z-1',
                            held.length <= 8 &&
                                'four-fevers-wide:min-[89.6875rem]:flex-[0_1_120px] four-fevers-wide:min-[89.6875rem]:*:h-[calc(100%+12px)] four-fevers-wide:min-[89.6875rem]:*:w-30',
                            index === held.length - 1 &&
                                'four-fevers-wide:min-[89.6875rem]:shrink-0',
                        )}
                    >
                        {draw(one, {
                            picture: held.length <= 8 && pictureOf(one),
                        })}
                    </li>
                ))}
                {stored && (
                    <li className={cn('@container min-w-0', SMALL_ONLY)}>
                        {draw(stored)}
                    </li>
                )}
            </ul>
        </section>
    );
}

function Card({
    card,
    name,
    fever,
    isStored,
    isPlayable,
    isOwnCity,
    picture,
    isOnRoleCard,
    isChosen,
    isShaded,
    onPress,
}: HeldCard & {
    name: string;
    /** Only where there is room for it. */
    picture?: ReactNode;
    /** On the role card there is no room for its band. */
    isOnRoleCard: boolean;
    isChosen: boolean;
    isShaded: boolean;
    onPress: () => void;
}) {
    const label = [
        `${fever === null ? t('Event') : feverName(fever)}, ${name}`,
        isOwnCity && t('Your city'),
        isStored && t('On your role card'),
        isPlayable && t('Can be played'),
    ]
        .filter(Boolean)
        .join('. ');

    return (
        <button
            type="button"
            data-hand-card={card}
            aria-label={label}
            aria-pressed={isChosen}
            onClick={onPress}
            className={cn(
                'relative flex size-full cursor-pointer flex-col rounded-piece bg-card-stock text-start text-key shadow-rest outline-none focus-visible:z-1 focus-visible:focus-table-inset forced-colors:border',
                isChosen &&
                    'z-1 -translate-y-1 outline-solid four-fevers-wide:min-[89.6875rem]:-translate-y-2.5',
                isChosen && MARK,
            )}
        >
            {!isOnRoleCard && (
                <span
                    className={cn(
                        'flex h-4 w-full shrink-0 items-center gap-1 rounded-t-[inherit] px-1 text-small/4 font-semibold four-fevers-tablet:h-4.5 four-fevers-wide:h-4.5 four-fevers-wide:min-[89.6875rem]:h-6.5 four-fevers-wide:min-[89.6875rem]:px-1.5',
                        fever === null && 'bg-key text-white',
                    )}
                    style={
                        fever === null
                            ? undefined
                            : { backgroundColor: feverColor(fever) }
                    }
                >
                    {fever === null ? (
                        <EventShape className="size-3 four-fevers-wide:min-[89.6875rem]:size-4" />
                    ) : (
                        <FeverShape
                            fever={fever}
                            className="size-3 four-fevers-wide:min-[89.6875rem]:size-4"
                        />
                    )}
                    {/* The shape is enough where the card is narrow. That it is stored is not said by any shape. */}
                    <span
                        className={cn(!isStored && 'hidden @min-[80px]:inline')}
                    >
                        {isStored
                            ? t('Role')
                            : fever === null
                              ? t('Event')
                              : feverName(fever)}
                    </span>
                </span>
            )}
            <span
                className={cn(
                    'px-1 text-count/3.5 font-semibold four-fevers-tablet:pt-0.5 four-fevers-tablet:text-small/4 four-fevers-tablet:font-semibold four-fevers-wide:pt-0.5 four-fevers-wide:text-small/4 four-fevers-wide:font-semibold four-fevers-wide:min-[89.6875rem]:px-1.5 four-fevers-wide:min-[89.6875rem]:pt-1.5 four-fevers-wide:min-[89.6875rem]:text-label/4.5',
                    isOnRoleCard &&
                        'four-fevers-wide:min-[89.6875rem]:pt-0.5 four-fevers-wide:min-[89.6875rem]:text-small/4',
                )}
            >
                {name}
            </span>
            {picture}
            {/* Blue on what can be played, and double on what lies on the role card. */}
            {(isPlayable || isStored) && !isChosen && (
                <span
                    aria-hidden
                    className={cn(
                        'pointer-events-none absolute inset-0 rounded-[inherit]',
                        isStored ? 'border-4 border-double' : 'border-3',
                        isPlayable ? 'border-enamel' : 'border-key',
                    )}
                />
            )}
            {isChosen && (
                <span
                    data-check=""
                    className="absolute -end-1 -top-1 grid size-4.5 place-items-center rounded-full border border-key bg-white text-key"
                >
                    <Check className="size-3" strokeWidth={4} aria-hidden />
                </span>
            )}
            <Shade isShaded={isShaded && !isChosen && !isOnRoleCard} />
        </button>
    );
}
