import { Ship } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { typeColor } from '@/components/game/badges';
import { glow } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { CardPile } from './card-pile';
import { Die } from './die';
import type { DieValue } from './die-roll';
import { PaperPanel } from './paper-panel';
import { Piece } from './piece';
import { CardPlace, PlayingCard } from './playing-card';
import { ROLLS } from './preview-round';
import { Back, Face, HAND, NAMES } from './preview-scene';
import { ScoreTrack } from './score-track';
import { TableSurface } from './table-surface';
import { TactileButton } from './tactile-button';
import { Token } from './token';

/** Only one thing on a page has the focus, so here the ring is drawn on the last layer of a card, as the card does it. */
const FOCUSED = '[&>span>span:last-child]:focus-table';

/** A card that can be played also rises with the focus. */
const RISEN = '[&>span]:[translate:0_-18px]!';

/** A die that is a button rises less, and takes its other shadow. */
const DIE_RISEN =
    '[&>span]:-translate-y-3 [&>span]:before:opacity-0 [&>span]:after:opacity-100';

const TOKEN_FOCUSED = '[&>span:last-child]:focus-table';

const DIE_VALUES: DieValue[] = [1, 2, 3, 4, 5, 6];

const FERRY = {
    name: 'Ferry',
    symbol: <Ship className="size-5" />,
    color: typeColor('ferry'),
    face: <Face id="ferry" symbol={<Ship />} />,
    count: 2,
};

const BUTTONS = [
    {
        variant: 'blue',
        label: 'Take the card',
        hover: 'after:opacity-100',
    },
    { variant: 'white', label: 'Cancel', hover: 'after:opacity-0' },
    { variant: 'red', label: 'Leave the game', hover: 'after:opacity-100' },
] as const;

/** Every finished part in every state, under its name. */
export function PreviewStates() {
    return (
        <TableSurface className="py-6 sm:p-6">
            <TableSurface
                material="felt"
                className="mx-auto grid max-w-5xl grid-cols-1 gap-10 px-3 py-8 max-sm:rounded-none sm:p-8"
            >
                <Part name="PlayingCard">
                    <State name="Only shown">
                        <PlayingCard {...FERRY} />
                    </State>
                    <State name="Can be played">
                        <PlayingCard {...FERRY} isPlayable onClick={noMove} />
                    </State>
                    <State name="Can be played, with focus">
                        <PlayingCard
                            {...FERRY}
                            isPlayable
                            onClick={noMove}
                            className={cn(FOCUSED, RISEN)}
                        />
                    </State>
                    <State name="Selected">
                        <PlayingCard
                            {...FERRY}
                            isPlayable
                            isSelected
                            onClick={noMove}
                        />
                    </State>
                    <State name="Selected, with focus">
                        <PlayingCard
                            {...FERRY}
                            isPlayable
                            isSelected
                            onClick={noMove}
                            className={FOCUSED}
                        />
                    </State>
                    <State name="Selected, waiting for the server">
                        <PlayingCard
                            {...FERRY}
                            isPlayable={false}
                            isSelected
                            reason="Your move is being sent"
                        />
                    </State>
                    <State name="Cannot be picked. Not your turn">
                        <PlayingCard
                            {...FERRY}
                            isPlayable={false}
                            reason="Not your turn"
                        />
                    </State>
                    <State name="Shaded, can be played">
                        <PlayingCard
                            {...FERRY}
                            isPlayable
                            isShaded
                            onClick={noMove}
                        />
                    </State>
                    <State name="Shaded, cannot be picked">
                        <PlayingCard
                            {...FERRY}
                            isPlayable={false}
                            isShaded
                            reason="Not part of the choice"
                        />
                    </State>
                    <State name="With a warning">
                        <PlayingCard
                            {...FERRY}
                            note="Hela turen"
                            isPlayable
                            onClick={noMove}
                        />
                    </State>
                    <State name="Without a picture">
                        <PlayingCard {...FERRY} face={undefined} />
                    </State>
                    <State name="Face down">
                        <PlayingCard isFaceDown back={<Back />} />
                    </State>
                    <State name="Face down, can be drawn">
                        <PlayingCard
                            isFaceDown
                            back={<Back />}
                            aria-label="Draw a card"
                            isPlayable
                            onClick={noMove}
                        />
                    </State>
                    <State name="Face down, without a picture">
                        <PlayingCard isFaceDown />
                    </State>
                    <State name="Turns over when pressed">
                        <TurningCard />
                    </State>
                </Part>
                <Part name="PlayingCard, compact">
                    <CompactRow />
                    <p className="max-w-prose text-small">
                        In this order: two that can be played, with a warning.
                        Selected. Only shown. Shaded. Cannot be picked. Face
                        down.
                    </p>
                </Part>
                <Part name="CardPlace">
                    <State name="Empty">
                        <CardPlace>Your next card</CardPlace>
                    </State>
                    <State name="A card is loading">
                        <CardPlace isLoading />
                    </State>
                    <State name="Empty, compact">
                        <CardPlace isCompact />
                    </State>
                    <State name="Loading, compact">
                        <CardPlace isCompact isLoading />
                    </State>
                </Part>
                <Part name="CardPile">
                    {[0, 1, 4, 5, 48, 100].map((count) => (
                        <State key={count} name={`${count} cards`}>
                            <CardPile
                                label="Deck"
                                count={count}
                                className="h-46 w-34"
                            >
                                <PlayingCard isFaceDown back={<Back />} />
                            </CardPile>
                        </State>
                    ))}
                    {[0, 9].map((count) => (
                        <State key={count} name={`${count} cards, used`}>
                            <CardPile
                                label="Used"
                                count={count}
                                isUsed
                                className="h-46 w-34"
                            >
                                <PlayingCard {...FERRY} count={undefined} />
                            </CardPile>
                        </State>
                    ))}
                </Part>
                {BUTTONS.map(({ variant, label, hover }) => (
                    <Part key={variant} name={`TactileButton, ${variant}`}>
                        <State name="Resting">
                            <TactileButton variant={variant}>
                                {label}
                            </TactileButton>
                        </State>
                        <State name="Under the pointer">
                            <TactileButton variant={variant} className={hover}>
                                {label}
                            </TactileButton>
                        </State>
                        <State name="Pressed">
                            <TactileButton
                                variant={variant}
                                className="translate-x-px translate-y-0.5 shadow-none"
                            >
                                {label}
                            </TactileButton>
                        </State>
                        <State name="With focus">
                            <TactileButton
                                variant={variant}
                                className="focus-table"
                            >
                                {label}
                            </TactileButton>
                        </State>
                        <State name="Busy">
                            <TactileButton variant={variant} isBusy>
                                {label}
                            </TactileButton>
                        </State>
                        <State name="Disabled. Pick a card first">
                            <TactileButton variant={variant} isDisabled>
                                {label}
                            </TactileButton>
                        </State>
                        <State name="As a link">
                            <TactileButton variant={variant} href="#scene">
                                To the scene
                            </TactileButton>
                        </State>
                    </Part>
                ))}
                <PaperPanelStates />
                <PieceStates />
                <DieStates />
                <TokenStates />
                <ScoreTrackStates />
                <Part name="glow">
                    <GlowingObjects />
                </Part>
            </TableSurface>
        </TableSurface>
    );
}

/** The open topic is among the lamp's own cases, further down, as it needs a lamp. */
function PaperPanelStates() {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Part name="PaperPanel">
            <State name="Resting">
                <PaperPanel className="p-5 text-body">
                    Draw two cards, or claim a route.
                </PaperPanel>
            </State>
            <State name="Slides in when it opens">
                <TactileButton
                    variant="white"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen(!isOpen)}
                >
                    The rules
                </TactileButton>
                <PaperPanel isOpen={isOpen} className="p-5 text-body">
                    Draw two cards, or claim a route.
                </PaperPanel>
            </State>
        </Part>
    );
}

function PieceStates() {
    const [drops, setDrops] = useState(0);

    return (
        <>
            <Part name="Piece, 10 px wide">
                {NAMES.map((name, seat) => (
                    <State key={name} name={`Seat ${seat}`}>
                        <span className="flex items-end gap-3">
                            <Piece seat={seat} className="w-10" />
                            <Piece seat={seat} className="h-8 w-2.5" />
                        </span>
                    </State>
                ))}
                <State name="Last move">
                    <Piece
                        seat={1}
                        isLastMove
                        aria-label={NAMES[1]}
                        className="w-10"
                    />
                </State>
                <State name="Shaded">
                    <span className="flex flex-col gap-2">
                        {NAMES.map((name, seat) => (
                            <Piece
                                key={name}
                                seat={seat}
                                isShaded
                                className="w-10"
                            />
                        ))}
                    </span>
                </State>
                <State name="Just placed">
                    <Piece key={drops} seat={2} isJustPlaced className="w-10" />
                    <TactileButton
                        variant="white"
                        onClick={() => setDrops(drops + 1)}
                    >
                        Place it again
                    </TactileButton>
                </State>
            </Part>
            <Part name="Piece, as a marker of 24 px">
                {NAMES.map((name, seat) => (
                    <State key={name} name={`Seat ${seat}`}>
                        <Piece seat={seat} isMarker className="size-6" />
                    </State>
                ))}
                <State name="Last move">
                    <Piece
                        seat={1}
                        isMarker
                        isLastMove
                        aria-label={NAMES[1]}
                        className="size-6"
                    />
                </State>
                <State name="Shaded">
                    <span className="flex gap-2">
                        {NAMES.map((name, seat) => (
                            <Piece
                                key={name}
                                seat={seat}
                                isMarker
                                isShaded
                                className="size-6"
                            />
                        ))}
                    </span>
                </State>
                <State name="32 px, beside the board">
                    <Piece seat={3} isMarker />
                </State>
            </Part>
        </>
    );
}

function DieStates() {
    const [rolls, setRolls] = useState(0);

    return (
        <Part name="Die">
            <State name="Not rolled">
                <Die value={null} rollId={0} />
            </State>
            {DIE_VALUES.map((value) => (
                <State key={value} name={`Result: ${value}`}>
                    <Die value={value} rollId={0} />
                </State>
            ))}
            <State name="Under the pointer">
                <Die
                    value={3}
                    rollId={0}
                    onClick={noMove}
                    className={DIE_RISEN}
                />
            </State>
            <State name="With focus">
                <Die
                    value={3}
                    rollId={0}
                    onClick={noMove}
                    className={cn(FOCUSED, DIE_RISEN)}
                />
            </State>
            <State name="Cannot be rolled now">
                <Die value={3} rollId={0} onClick={noMove} isDisabled />
            </State>
            <State name="Cannot be rolled now, with focus">
                <Die
                    value={3}
                    rollId={0}
                    onClick={noMove}
                    isDisabled
                    className={FOCUSED}
                />
            </State>
            <State name="Rolls when pressed. The second roll gives the same number">
                <Die
                    value={
                        rolls === 0 ? null : ROLLS[(rolls - 1) % ROLLS.length]
                    }
                    rollId={rolls}
                    onClick={() => setRolls(rolls + 1)}
                />
            </State>
        </Part>
    );
}

/** What the last token becomes, one after the other. */
const TOKEN_CHANGES = [{}, { isEarned: true }, { isSpent: true }] as const;

function TokenStates() {
    const [isPicked, setIsPicked] = useState(false);
    const [change, setChange] = useState(0);

    return (
        <Part name="Token">
            <State name="Resting">
                <Token name="Bonus" symbol="+2" />
            </State>
            <State name="Selected">
                <Token name="Bonus" symbol="+2" isSelected />
            </State>
            <State name="With focus">
                <Token
                    name="Bonus"
                    symbol="+2"
                    onClick={noMove}
                    className={TOKEN_FOCUSED}
                />
            </State>
            <State name="Selected, with focus">
                <Token
                    name="Bonus"
                    symbol="+2"
                    isSelected
                    onClick={noMove}
                    className={TOKEN_FOCUSED}
                />
            </State>
            <State name="Earned">
                <Token name="Bonus" symbol="+2" isEarned />
            </State>
            <State name="Earned and selected">
                <Token name="Bonus" symbol="+2" isEarned isSelected />
            </State>
            <State name="Spent">
                <Token name="Bonus" symbol="+2" isSpent />
            </State>
            <State name="Shaded">
                <Token name="Bonus" symbol="+2" isShaded />
            </State>
            <State name="Earned, shaded">
                <Token name="Bonus" symbol="+2" isEarned isShaded />
            </State>
            <State name="Picked and let go when pressed">
                <Token
                    name="Bonus"
                    symbol="+2"
                    isSelected={isPicked}
                    onClick={() => setIsPicked(!isPicked)}
                />
            </State>
            <State name="Lands when it is earned, or comes back from spent">
                <Token name="Bonus" symbol="+2" {...TOKEN_CHANGES[change]} />
                <TactileButton
                    variant="white"
                    onClick={() =>
                        setChange((change + 1) % TOKEN_CHANGES.length)
                    }
                >
                    Change it
                </TactileButton>
            </State>
        </Part>
    );
}

/** Everyone on the first space, then apart, then two past the last one. */
const SCORES = [
    [0, 0, 0, 0, 0],
    [4, 7, 7, 12, 19],
    [15, 20, 7, 24, 31],
];

const HIGHEST = 20;

function ScoreTrackStates() {
    const [round, setRound] = useState(0);
    const track = {
        highest: HIGHEST,
        players: SCORES[round].map((score, seat) => ({
            seat,
            name: NAMES[seat],
            score,
        })),
    };

    return (
        <Part name="ScoreTrack">
            {/* Five markers on the first space reach 16 px outside the track. */}
            <ScoreTrack material="felt" {...track} className="w-full px-4" />
            <PaperPanel className="w-full px-4 py-5 sm:px-6">
                <ScoreTrack material="sheet" {...track} />
            </PaperPanel>
            <TactileButton
                onClick={() => setRound((round + 1) % SCORES.length)}
            >
                Move the markers
            </TactileButton>
            <p className="max-w-prose text-small">
                On felt and on a sheet. First all five share a space, then two
                do, then three have reached the end, two of them with more
                points than the track has.
            </p>
        </Part>
    );
}

/** Light around one object for one moment. Not on a Piece, which is a drawing and cannot hold the light. */
function GlowingObjects() {
    const objects = useRef<HTMLDivElement>(null);
    const [next, setNext] = useState(0);

    return (
        <>
            <div ref={objects} className="flex flex-wrap items-end gap-10 p-2">
                <Die value={5} rollId={0} />
                <Token name="Bonus" symbol="+2" isEarned />
                <PaperPanel className="relative p-5 text-body">
                    A sheet
                </PaperPanel>
            </div>
            <TactileButton
                onClick={() => {
                    const all = objects.current!.children;

                    glow(all[next]);
                    setNext((next + 1) % all.length);
                }}
            >
                Light the next one
            </TactileButton>
            <p className="max-w-prose text-small">
                With reduced motion there is no light.
            </p>
        </>
    );
}

/** The states only show how they look. */
function noMove() {}

function Part({ name, children }: { name: string; children: ReactNode }) {
    return (
        <section className="grid gap-8">
            <h2 className="text-heading">{name}</h2>
            <div className="flex flex-wrap items-end gap-x-4 gap-y-8">
                {children}
            </div>
        </section>
    );
}

function State({ name, children }: { name: string; children: ReactNode }) {
    return (
        <figure className="flex min-w-24 flex-col items-start gap-2">
            {children}
            <figcaption className="min-h-[3lh] max-w-32 text-small leading-tight">
                {name}
            </figcaption>
        </figure>
    );
}

function TurningCard() {
    const [isFaceDown, setIsFaceDown] = useState(true);
    const press = {
        isPlayable: true,
        onClick: () => setIsFaceDown(!isFaceDown),
    } as const;

    // One card in one place, so that it turns over. Two cards would only change.
    return (
        <PlayingCard
            key="turning"
            {...press}
            {...(isFaceDown
                ? {
                      isFaceDown,
                      back: <Back />,
                      'aria-label': 'Turn the card over',
                  }
                : FERRY)}
        />
    );
}

/** Seven in a row, with the two real warnings of a game. They fit in one row until a warning makes its card wider. */
function CompactRow() {
    const cards = [
        { note: 'Hela turen', isPlayable: true, onClick: noMove },
        { note: 'Bara 1:a kortet', isPlayable: true, onClick: noMove },
        { isPlayable: true, isSelected: true, onClick: noMove },
        {},
        { isShaded: true },
        { isPlayable: false, reason: 'Not your turn' },
    ] as const;

    return (
        <div className="flex max-w-88 flex-wrap gap-1.5">
            {/* The taxi is the last card of the hand, and the one that takes the whole turn. */}
            {[...HAND.slice(-1), ...HAND.slice(0, 5)].map(
                ({ id, name, symbol, count }, index) => (
                    <PlayingCard
                        key={id}
                        name={name}
                        symbol={symbol}
                        color={typeColor(id)}
                        face={<Face id={id} symbol={null} />}
                        count={count}
                        isCompact
                        {...cards[index]}
                    />
                ),
            )}
            <PlayingCard isFaceDown back={<Back />} isCompact />
        </div>
    );
}
