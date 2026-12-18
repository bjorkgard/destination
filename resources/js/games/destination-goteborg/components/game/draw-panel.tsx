import { useEffect, useRef, useState } from 'react';
import { TypeBadge } from '@/components/game/badges';
import { CardArt } from '@/games/destination-goteborg/components/game/card-art';
import {
    BusySpinner,
    GameButton,
    PanelHeading,
    focusRing,
} from '@/components/game/controls';
import type { Moves } from '@/components/game/controls';
import {
    canOnlyPass,
    isStrayPress,
    isWaiting,
    typeName,
    typeNameInSentence,
} from '@/lib/game';
import { cn } from '@/lib/utils';
import type { GameData, VehicleType } from '@/types/game';
import { t, tc } from '@/lib/i18n';

const ROW_LENGTH = 5;

function isOwnSecondCard(game: GameData): boolean {
    return game.view.phase === 'choose_second_card' && !isWaiting(game);
}

export function DrawPanel({ game, moves }: { game: GameData; moves: Moves }) {
    const { view, legalActions } = game;
    const isWatching = isWaiting(game);
    const isSecondCard = isOwnSecondCard(game);

    if (canOnlyPass(legalActions)) {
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

    return (
        <div className="flex flex-col gap-3">
            <PanelHeading>
                {isWatching
                    ? t('Draw on your turn')
                    : isSecondCard
                      ? t('Draw one more card')
                      : t('Draw cards')}
            </PanelHeading>
            {view.faceUp.length === 0 ? (
                <p>{t('No face-up cards.')}</p>
            ) : (
                <div className="grid grid-cols-5 gap-2 max-[22rem]:grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))]">
                    {Array.from({ length: ROW_LENGTH }, (_, index) =>
                        index < view.faceUp.length ? (
                            <FaceUpCard
                                key={index}
                                type={view.faceUp[index]}
                                action={legalActions.findIndex(
                                    (action) =>
                                        action.kind === 'draw_face_up' &&
                                        action.index === index,
                                )}
                                isWatching={isWatching}
                                moves={moves}
                            />
                        ) : (
                            <div
                                key={index}
                                className="min-h-22 rounded-md border border-dashed border-game-control"
                            />
                        ),
                    )}
                </div>
            )}
            <DrawFromDecks game={game} moves={moves} />
        </div>
    );
}

function FaceUpCard({
    type,
    action,
    isWatching,
    moves,
}: {
    type: VehicleType;
    /** -1 when the card may not be taken. */
    action: number;
    /** Whether it is the turn of another. The cards then stay easy to read, because people plan with them. */
    isWatching: boolean;
    moves: Moves;
}) {
    const isTaxi = type === 'taxi';
    const isLegal = action !== -1;
    const isBusy = isLegal && moves.pending === action;
    const isInactive = !isLegal || moves.pending !== null;
    const label = isWatching
        ? t(':type. Not your turn.', { type: typeName(type) })
        : isTaxi
          ? isLegal
              ? t('Take taxi. Uses your whole turn.')
              : t('Taxi. First card only.')
          : t('Take :type', { type: typeNameInSentence(type) });

    return (
        <button
            type="button"
            data-action={isLegal ? action : undefined}
            aria-label={label}
            aria-disabled={isInactive || undefined}
            onClick={isInactive ? undefined : () => moves.send(action)}
            className={cn(
                'group flex min-h-22 min-w-0 flex-col justify-center gap-1 rounded-md border border-game-control bg-white p-1 text-center text-xs font-medium transition-colors hover:bg-game-tint aria-disabled:cursor-not-allowed aria-disabled:hover:bg-white',
                focusRing,
                isWatching && 'border-border',
            )}
        >
            <span
                className={cn(
                    'flex flex-col gap-1',
                    !isWatching && 'group-aria-disabled:opacity-50',
                )}
            >
                <span className="relative">
                    <CardArt type={type} isFront className="h-[44px] w-full" />
                    {isBusy ? (
                        <span className="absolute end-1 top-1 rounded-sm bg-white">
                            <BusySpinner className="size-5.5" />
                        </span>
                    ) : (
                        <TypeBadge
                            type={type}
                            isOnBoard
                            className="absolute end-1 top-1 size-5.5"
                        />
                    )}
                </span>
                {/* The taxi shows its rule instead, so that the card keeps its height. The label names it. */}
                {!isTaxi && typeName(type)}
            </span>
            {isTaxi && (
                <span className="text-xs/3.5 text-game-muted">
                    {isLegal || isWatching
                        ? t('Whole turn')
                        : t('1st card only')}
                </span>
            )}
        </button>
    );
}

function DrawFromDecks({ game, moves }: { game: GameData; moves: Moves }) {
    const { view, legalActions } = game;
    const [question, setQuestion] = useState<'asked' | 'cancelled' | null>(
        null,
    );
    /** The buttons of the question appear right under the pointer, so a double press must not answer it. */
    const askedAt = useRef(-Infinity);
    const blindAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_blind',
    );
    const tripsAction = legalActions.findIndex(
        ({ kind }) => kind === 'draw_trips',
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

    if (question === 'asked' && tripsAction !== -1) {
        return (
            <div className="flex flex-col gap-2">
                <DrawTripsQuestion />
                <div className="grid grid-cols-2 gap-2">
                    <GameButton
                        aria-describedby="draw-trips-question"
                        isBusy={moves.pending === tripsAction}
                        isDisabled={moves.pending !== null}
                        onClick={() => answer(() => moves.send(tripsAction))}
                    >
                        {t('Draw trips')}
                    </GameButton>
                    <GameButton
                        variant="outline"
                        isDisabled={moves.pending !== null}
                        onClick={() => answer(() => setQuestion('cancelled'))}
                    >
                        {t('Cancel')}
                    </GameButton>
                </div>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-2 gap-2">
            <DeckButton
                title={t('Draw from deck')}
                action={blindAction}
                line={
                    view.deckCount > 0
                        ? tc(
                              ':count card left|:count cards left',
                              view.deckCount,
                          )
                        : view.discardCount > 0
                          ? tc(
                                'Shuffles :count used card|Shuffles :count used cards',
                                view.discardCount,
                            )
                          : t('No cards left')
                }
                isLegal={blindAction !== -1}
                isBusy={blindAction !== -1 && moves.pending === blindAction}
                isSending={moves.pending !== null}
                onClick={() => moves.send(blindAction)}
            />
            <DeckButton
                title={t('Draw trips')}
                action={tripsAction}
                // Back to where the question was asked from.
                autoFocus={question === 'cancelled'}
                line={
                    isOwnSecondCard(game)
                        ? t('Not after a card')
                        : view.tripDeckCount > 0
                          ? t('Uses your whole turn')
                          : t('No trips left')
                }
                isLegal={tripsAction !== -1}
                isSending={moves.pending !== null}
                // The guide shows its hint instead of the question.
                onClick={() => {
                    if (moves.guide === undefined) {
                        askedAt.current = performance.now();
                        setQuestion('asked');
                    } else {
                        moves.send(tripsAction);
                    }
                }}
            />
        </div>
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
            {t(
                'You must keep at least one trip. Missed trips take points away.',
            )}
        </p>
    );
}

function DeckButton({
    title,
    action,
    line,
    isLegal,
    isBusy,
    isSending,
    autoFocus,
    onClick,
}: {
    title: string;
    /** -1 when it may not be drawn. */
    action: number;
    line: string;
    isLegal: boolean;
    isBusy?: boolean;
    isSending: boolean;
    autoFocus?: boolean;
    onClick: () => void;
}) {
    return (
        <GameButton
            variant="outline"
            data-action={isLegal ? action : undefined}
            autoFocus={autoFocus}
            isDisabled={!isLegal || isSending}
            isBusy={isBusy}
            onClick={onClick}
            className={cn(
                'min-h-18 px-2',
                // The line says why, so it stays readable.
                !isLegal && 'aria-disabled:opacity-100',
            )}
        >
            <span className="flex flex-col">
                <span className={cn(!isLegal && 'opacity-50')}>{title}</span>
                <span className="text-sm font-normal text-game-muted">
                    {line}
                </span>
            </span>
        </GameButton>
    );
}
