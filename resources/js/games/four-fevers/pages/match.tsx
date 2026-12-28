import { Head } from '@inertiajs/react';
import { useEffect, useEffectEvent, useState } from 'react';
import type { MouseEvent } from 'react';
import { Actions } from '../components/actions';
import { Hand } from '../components/hand';
import { Seats } from '../components/seats';
import { StateOfWorld } from '../components/state-of-world';
import { StatusLine } from '../components/status-line';
import { Table } from '../components/table';
import { Tools } from '../components/tools';
import { Turn } from '../components/turn';
import { useMapView } from '../components/use-map-view';
import { WorldMap } from '../components/world-map';
import {
    cityMarks,
    cures,
    discards,
    playableEvents,
    waysTo,
} from '../lib/choices';
import type { RowName } from '../lib/choices';
import { NO_PAUSE, tableMoment } from '../lib/moment';
import type { Picked } from '../lib/moment';
import { isEventCard } from '../lib/names';
import type { Table as TableProps } from '../types';

/** Everything that lies on the table. A press beside it lets go of what is picked. */
const OBJECTS = 'button, a, [data-board], [data-part]';

export default function ShowMatch(table: TableProps) {
    const { match, map, rules } = table;
    const own = match.seats[match.seat];
    const [picked, setPicked] = useState<Picked | null>(null);
    /** The cards that are chosen to discard or to pay for a cure. */
    const [cards, setCards] = useState<string[]>([]);
    const view = useMapView(map, own.cityId);
    const { slip, lamp } = tableMoment({
        match,
        events: match.events,
        picked,
        pause: NO_PAUSE,
        isSheetOpen: false,
        isMovePending: false,
        hasMessage: false,
        isTabHidden: false,
        ending: 'new',
    });
    const isDown = lamp?.isDown ?? false;
    /** What a press on a card puts down and takes up, while cards are chosen. Null while none are. */
    const choosable =
        slip === 'discard'
            ? discards(match).map(({ id }) => id)
            : slip === 'cure'
              ? cures(match).flatMap((cure) => cure.cards)
              : null;
    const chosen =
        choosable !== null
            ? cards
            : picked?.kind === 'city'
              ? [picked.cityId]
              : picked?.kind === 'event'
                ? [picked.event]
                : [];

    function pick(next: Picked | null, paying: string[] = []) {
        setPicked(next);
        setCards(paying);
    }

    function letGo() {
        pick(null);
    }

    function pickCity(cityId: string) {
        const isReachable = waysTo(match, cityId).length > 0;

        // A press on the own city opens what can be done there.
        pick(
            cityId === own.cityId
                ? { kind: 'actions' }
                : { kind: 'city', cityId, pawn: null },
        );
        view.show(cityId, isReachable ? own.cityId : null);
    }

    function pressMap(cityIds: string[]) {
        if (cityIds.length === 0) {
            letGo();
        } else if (cityIds.length === 1) {
            pickCity(cityIds[0]);
        }

        // With several the slip asks which one, and none is picked in silence.
    }

    function pickRow(name: RowName) {
        // The row only says that a press on the map does it.
        if (name === 'move') {
            letGo();

            return;
        }

        pick(
            { kind: name },
            name === 'cure' ? cures(match)[0]?.chosen : undefined,
        );
    }

    function pressCard(card: string) {
        if (choosable?.includes(card)) {
            setCards((current) =>
                current.includes(card)
                    ? current.filter((one) => one !== card)
                    : [...current, card],
            );
        } else if (isEventCard(card)) {
            if (playableEvents(match).includes(card)) {
                pick({ kind: 'event', event: card, cityId: null });
            }
        } else if (choosable === null) {
            pickCity(card);
        }
    }

    // The sheets and the moves to the server come with the slip.
    function openSheet() {}
    function sendDraw() {}

    const handleEscape = useEffectEvent((event: KeyboardEvent) => {
        // A menu that closes has taken the key.
        if (event.key === 'Escape' && !event.defaultPrevented) {
            letGo();
        }
    });

    // Nothing has the focus after a press on the bare table, so the page listens for it all.
    useEffect(() => {
        const listener = (event: KeyboardEvent) => handleEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, []);

    function pressTable({ target, currentTarget }: MouseEvent<HTMLElement>) {
        // What lies above the table is not in it, though React tells of its presses too.
        if (
            target instanceof Element &&
            currentTarget.contains(target) &&
            target.closest(OBJECTS) === null
        ) {
            letGo();
        }
    }

    return (
        <>
            <Head title="Four Fevers" />
            <Table
                lamp={lamp}
                onClick={pressTable}
                status={<StatusLine match={match} rules={rules} />}
                seats={<Seats match={match} map={map} onOpen={openSheet} />}
                board={
                    <WorldMap
                        table={table}
                        view={view}
                        marks={cityMarks(match)}
                        picked={
                            picked?.kind === 'city'
                                ? {
                                      cityId: picked.cityId,
                                      from:
                                          waysTo(match, picked.cityId).length >
                                          0
                                              ? own.cityId
                                              : null,
                                  }
                                : null
                        }
                        isShaded={isDown}
                        onPress={pressMap}
                    />
                }
                world={
                    <StateOfWorld
                        match={match}
                        rules={rules}
                        isShaded={isDown}
                        onOpen={openSheet}
                    />
                }
                turn={
                    <Turn
                        match={match}
                        rules={rules}
                        picked={picked}
                        onPick={(next) => pick(next)}
                        onDraw={sendDraw}
                    />
                }
                actions={
                    <Actions table={table} picked={picked} onPick={pickRow} />
                }
                hand={
                    <Hand
                        table={table}
                        chosen={chosen}
                        isShaded={isDown}
                        onPress={pressCard}
                        onOpenRole={openSheet}
                    />
                }
                tools={
                    <Tools
                        isWholeMap={view.isWhole}
                        onToggleMap={view.toggle}
                        isShaded={isDown}
                        onOpenCities={openSheet}
                    />
                }
            />
        </>
    );
}
