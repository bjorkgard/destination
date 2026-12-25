import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';
import {
    GameButton,
    PanelHeading,
    focusRing,
} from '@/components/game/controls';
import type { Moves } from '@/components/game/controls';
import { CardPlace, PlayingCard } from '@/components/table/playing-card';
import { cardPrint } from '@/games/destination-goteborg/components/game/card-art';
import { CardBack } from '@/games/destination-goteborg/components/game/card-back';
import { canOnlyPass, isStrayPress, isWaiting } from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData } from '@/types/game';
import { t, tc } from '@/lib/i18n';

const ROW_LENGTH = 5;

type PanelProps = {
    game: GameData;
    moves: Moves;
    /** Four columns of 72 px in the side panel, and not seven of 44 px in one row. */
    isWide: boolean;
};

export function DrawPanel(props: PanelProps) {
    const { game, moves } = props;

    if (!canOnlyPass(game.legalActions)) {
        return <Piles {...props} />;
    }

    return (
        <div className="flex flex-col items-start gap-3">
            <PanelHeading>{t('No moves left')}</PanelHeading>
            <p>
                {t(
                    'There are no cards or trips to draw, and you cannot pay for any route.',
                )}
            </p>
            <GameButton
                isBusy={moves.pending !== null}
                onClick={() => moves.send(0)}
            >
                {t('Pass')}
            </GameButton>
        </div>
    );
}

/** The two decks and the open cards. The question before drawing trips takes their place, so that nothing has to scroll. */
function Piles({ game, moves, isWide }: PanelProps) {
    const { view, legalActions } = game;
    const [question, setQuestion] = useState<'asked' | 'cancelled' | null>(
        null,
    );
    /** The buttons of the question appear right under the pointer, so a double press must not answer it. */
    const askedAt = useRef(-Infinity);
    const isWatching = isWaiting(game);
    const isSecondCard = view.phase === 'choose_second_card' && !isWatching;
    const blindAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_blind',
    );
    const tripsAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_trips',
    );
    const faceUpActions = view.faceUp.map((_, place) =>
        legalActions.findIndex(
            (action) =>
                action.kind === 'draw_face_up' && action.index === place,
        ),
    );

    // The turn can end while the question is open. It must not be there again on the next one.
    if (question !== null && tripsAction === -1) {
        setQuestion(null);
    }

    function answer(onAnswer: () => void) {
        if (!isStrayPress(performance.now(), askedAt.current)) {
            onAnswer();
        }
    }

    /** Why a card cannot be taken now, or null when it can. */
    function reasonAgainst(action: number): string | null {
        if (action !== -1) {
            return moves.pending === null ? null : t('Sending your move…');
        }

        return isWatching ? t('Not your turn') : t('Not after a card');
    }

    /** What every pile and open card shares. */
    function pile(action: number, onClick = () => moves.send(action)) {
        const reason = reasonAgainst(action);

        return {
            // On the control itself, because the guide points at it.
            'data-action': action === -1 ? undefined : action,
            isCompact: !isWide,
            isSelected: action !== -1 && moves.pending === action,
            className: 'w-full',
            ...(reason === null
                ? { isPlayable: true as const, onClick }
                : { isPlayable: false as const, reason }),
        };
    }

    /** The card takes no press when it cannot be taken, so its place says why. A second press while a move is sent says nothing. */
    function explain(action: number) {
        const reason = reasonAgainst(action);

        return reason === null || moves.pending !== null
            ? undefined
            : () => toast(reason, { id: 'pile' });
    }

    return (
        <div className="flex flex-col gap-2 lg:gap-3">
            <PanelHeading>
                {isWatching
                    ? t('Draw on your turn')
                    : isSecondCard
                      ? t('Draw one more card')
                      : t('Draw cards')}
            </PanelHeading>
            {question === 'asked' && tripsAction !== -1 ? (
                <div className="flex flex-col gap-2">
                    <DrawTripsQuestion />
                    <div className="grid grid-cols-2 gap-2">
                        <GameButton
                            aria-describedby="draw-trips-question"
                            isBusy={moves.pending === tripsAction}
                            isDisabled={moves.pending !== null}
                            onClick={() =>
                                answer(() => moves.send(tripsAction))
                            }
                        >
                            {t('Draw trips')}
                        </GameButton>
                        <GameButton
                            variant="outline"
                            isDisabled={moves.pending !== null}
                            onClick={() =>
                                answer(() => setQuestion('cancelled'))
                            }
                            className="text-game-navy"
                        >
                            {t('Cancel')}
                        </GameButton>
                    </div>
                </div>
            ) : (
                <div
                    className={cn(
                        'grid items-start',
                        isWide
                            ? 'grid-cols-[repeat(4,minmax(0,4.5rem))] justify-between gap-y-2'
                            : 'grid-cols-[repeat(auto-fit,2.75rem)] justify-center gap-1.5',
                    )}
                >
                    {view.deckCount + view.discardCount === 0 ? (
                        <EmptyPlace isWide={isWide}>
                            {t('No cards left')}
                        </EmptyPlace>
                    ) : (
                        <Deck onClick={explain(blindAction)}>
                            <PlayingCard
                                {...pile(blindAction)}
                                isFaceDown
                                back={
                                    <CardBack
                                        kind="cards"
                                        count={
                                            view.deckCount || view.discardCount
                                        }
                                        isShuffled={view.deckCount === 0}
                                    />
                                }
                                aria-label={`${t('Draw from deck')}. ${
                                    view.deckCount > 0
                                        ? tc(
                                              ':count card left|:count cards left',
                                              view.deckCount,
                                          )
                                        : tc(
                                              'Shuffles :count used card|Shuffles :count used cards',
                                              view.discardCount,
                                          )
                                }`}
                            />
                        </Deck>
                    )}
                    {view.tripDeckCount === 0 ? (
                        <EmptyPlace isWide={isWide}>
                            {t('No trips left')}
                        </EmptyPlace>
                    ) : (
                        <Deck onClick={explain(tripsAction)}>
                            <PlayingCard
                                {...pile(tripsAction, () => {
                                    // The guide shows its hint instead of the question.
                                    if (moves.guide === undefined) {
                                        askedAt.current = performance.now();
                                        setQuestion('asked');
                                    } else {
                                        moves.send(tripsAction);
                                    }
                                })}
                                // Back to where the question was asked from.
                                autoFocus={question === 'cancelled'}
                                isFaceDown
                                back={
                                    <CardBack
                                        kind="trips"
                                        count={view.tripDeckCount}
                                    />
                                }
                                aria-label={[
                                    t('Draw trips'),
                                    tc(
                                        ':count trip|:count trips',
                                        view.tripDeckCount,
                                    ),
                                    ...(tripsAction === -1
                                        ? []
                                        : [t('Uses your whole turn')]),
                                ].join('. ')}
                            />
                        </Deck>
                    )}
                    {view.faceUp.map((type, place) => (
                        <div
                            key={place}
                            onClick={explain(faceUpActions[place])}
                        >
                            <PlayingCard
                                {...cardPrint(type)}
                                {...pile(faceUpActions[place])}
                                note={
                                    type !== 'taxi'
                                        ? undefined
                                        : isSecondCard
                                          ? t('1st card only')
                                          : t('Whole turn')
                                }
                            />
                        </div>
                    ))}
                    {Array.from(
                        { length: ROW_LENGTH - view.faceUp.length },
                        (_, place) => (
                            <EmptyPlace
                                key={`empty-${place}`}
                                isWide={isWide}
                            />
                        ),
                    )}
                </div>
            )}
        </div>
    );
}

/** The top card, over the edge of those under it. */
function Deck({
    onClick,
    children,
}: {
    onClick: (() => void) | undefined;
    children: ReactNode;
}) {
    return (
        <div onClick={onClick} className="relative grid">
            <span className="absolute inset-0 translate-0.75 rounded-card bg-card-stock shadow-rest" />
            {children}
        </div>
    );
}

function EmptyPlace({
    isWide,
    children,
}: {
    isWide: boolean;
    children?: string;
}) {
    return (
        <CardPlace
            isCompact={!isWide}
            className="w-full p-0.5 text-xs text-on-felt-soft"
        >
            {children}
        </CardPlace>
    );
}

/** It takes the focus when it appears, so that a second press of the same key answers nothing. */
function DrawTripsQuestion() {
    const question = useRef<HTMLParagraphElement>(null);

    useEffect(() => question.current?.focus(), []);

    return (
        <p
            ref={question}
            id="draw-trips-question"
            tabIndex={-1}
            className={cn('rounded-sm text-sm', focusRing)}
        >
            {`${t('Uses your whole turn')}. ${t('You must keep at least one trip. Missed trips take points away.')}`}
        </p>
    );
}
