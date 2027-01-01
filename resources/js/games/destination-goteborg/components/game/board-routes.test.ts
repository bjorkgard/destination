import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vite-plus/test';
import { findRoute, findStation } from '@/lib/game';
import type { Point } from '@/lib/game';
import { setLocaleFrom } from '@/lib/i18n';
import { TripPins } from '@/components/game/board-shapes';
import type {
    GameData,
    GameMap,
    MarkedTrip,
    Route,
    Rules,
    Trip,
} from '@/types/game';
import { NO_EDGE, PARALLEL_SHIFT, SIGN } from '../../lib/board-view';
import { BoardDrawing, reportTap } from './board';

beforeAll(() =>
    setLocaleFrom({ locale: 'en', translations: { locale: 'en', texts: {} } }),
);

/** The real board, because the lines are ordered for its routes. */
const map: GameMap = JSON.parse(
    readFileSync(
        new URL('../../../../../maps/goteborg.json', import.meta.url),
        'utf8',
    ),
);

const rules: Rules = {
    routePoints: { 1: 1, 2: 2, 3: 4, 4: 7, 5: 10, 6: 15 },
    closedParallelSeats: 3,
    longestRouteBonus: 10,
    lastRoundCars: 3,
};

/** Runs beside a second line, and has two stations of its own. */
const PICKED = 'korsvagen-molndal-a';
const BESIDE = 'korsvagen-molndal-b';

/** A game where one player, the second if nothing else is said, has these routes and took them after your last move. You are the first. */
function game(claimed: string[] = [], owner = 1, viewer = 0): GameData {
    const claims = claimed.map((routeId) => ({
        routeId,
        type: null,
        taxis: 0,
    }));
    const seat = { carsLeft: 45, score: 0, cardCount: 4, tripCount: 2 };
    const player = {
        avatar: null,
        botLevel: null,
        heldByBot: false,
        left: false,
    };
    const names = ['You', 'Birgitta', 'Carl', 'Doris', 'Erik'].slice(
        0,
        Math.max(2, owner + 1, viewer + 1),
    );

    return {
        id: 'game',
        channel: null,
        isRoom: false,
        version: 2,
        status: 'playing',
        deadline: null,
        serverTime: '2026-12-14T12:00:00.000000Z',
        missedTurns: 0,
        isAccountSeat: false,
        seats: names.map((name) => ({ ...player, name })),
        legalActions: [],
        completedTripIds: [],
        events: claims.map((claim, index) => ({
            sequence: index + 1,
            type: 'route_claimed',
            data: { seat: owner, points: 1, ...claim },
        })),
        results: null,
        flight: null,
        flightToken: null,
        view: {
            seat: viewer,
            phase: 'choose_action',
            activeSeat: 0,
            turnOrder: names.map((_, index) => index),
            turnsLeft: null,
            faceUp: [],
            deckCount: 10,
            discardCount: 0,
            tripDeckCount: 10,
            cards: [],
            trips: [],
            offeredTrips: [],
            seats: names.map((_, index) => ({
                ...seat,
                claims: index === owner ? claims : [],
            })),
        },
    };
}

function draw({
    scale = 1,
    claimed,
    owner,
    viewer,
    claimable = [],
    picked = null,
    station = null,
    isShaded = false,
    boardRules = rules,
    trips = [],
}: {
    scale?: number;
    claimed?: string[];
    owner?: number;
    viewer?: number;
    claimable?: string[];
    picked?: string | null;
    station?: string | null;
    isShaded?: boolean;
    boardRules?: Rules;
    trips?: MarkedTrip[];
} = {}): string {
    return renderToStaticMarkup(
        createElement(
            'svg',
            null,
            createElement(BoardDrawing, {
                map,
                game: game(claimed, owner, viewer),
                rules: boardRules,
                scale,
                edge: NO_EDGE,
                claimable: new Set(claimable),
                selectedRouteId: picked,
                selectedStationId: station,
                isShaded,
                trips,
            }),
        ),
    );
}

type Drawn = {
    route: Route;
    markup: string;
    start: Point;
    angle: number;
    steps: { x: number; width: number; height: number }[];
};

function numberIn(tag: string, name: string): number {
    return Number(tag.match(new RegExp(` ${name}="([^"]*)"`))![1]);
}

/** The group that starts here, with the groups inside it. */
function groupAt(html: string, start: number): string {
    let depth = 0;

    for (const { 0: tag, 1: end, index } of html
        .slice(start)
        .matchAll(/<(\/?)g\b[^>]*>/g)) {
        depth += end === '' ? 1 : -1;

        if (depth === 0) {
            return html.slice(start, start + index + tag.length);
        }
    }

    throw new Error('The group has no end.');
}

/** Every route in the order it is drawn, read from the markup. */
function drawnRoutes(html: string): Drawn[] {
    return [...html.matchAll(/<g data-route="([^"]*)"/g)].map(
        ({ 1: id, index }) => {
            const markup = groupAt(html, index);
            const [x, y, angle, gap] = markup
                .match(
                    /translate\((\S+) (\S+)\) rotate\((\S+)\) translate\((\S+) 0\)/,
                )!
                .slice(1)
                .map(Number);
            const radians = (angle * Math.PI) / 180;

            return {
                route: findRoute(map, id),
                markup,
                start: {
                    x: x + gap * Math.cos(radians),
                    y: y + gap * Math.sin(radians),
                },
                angle: radians,
                steps: [
                    ...markup.matchAll(/<rect[^>]* fill="var\(--color-type-/g),
                ].map(([step]) => ({
                    x: numberIn(step, 'x'),
                    width: numberIn(step, 'width'),
                    height: numberIn(step, 'height'),
                })),
            };
        },
    );
}

function drawnRoute(html: string, id: string): Drawn {
    return drawnRoutes(html).find(({ route }) => route.id === id)!;
}

/** The place of a point seen from the first step: along the route and across it. */
function alongAndAcross({ start, angle }: Drawn, { x, y }: Point): Point {
    const [dx, dy] = [x - start.x, y - start.y];

    return {
        x: dx * Math.cos(angle) + dy * Math.sin(angle),
        y: dy * Math.cos(angle) - dx * Math.sin(angle),
    };
}

/** What shows of the bed outside the steps, in pixels, which is also units at scale 1. */
const CASING = 2;

/** The colour of the bed, and of every dark line. */
const STRIP = 'stroke-(--color-strip)';
const BED = /<rect[^>]*stroke-\(--color-strip\)[^>]*>/;

/** The middle of the drawn line of a route. */
function middleOfLine({ start, angle, steps }: Drawn): Point {
    const half = (steps.at(-1)!.x + steps.at(-1)!.width) / 2;

    return {
        x: start.x + half * Math.cos(angle),
        y: start.y + half * Math.sin(angle),
    };
}

/** What the board tells its page after a tap on this place. */
function tapAt(point: Point, scale: number) {
    const told = {
        onTapStation: vi.fn(),
        onTapRoutes: vi.fn(),
        onTapEmpty: vi.fn(),
    };

    reportTap(point, scale, map, told);

    return told;
}

function covers(drawn: Drawn, point: Point, casing: number): boolean {
    const { x, y } = alongAndAcross(drawn, point);
    const last = drawn.steps.at(-1)!;

    return (
        x > -casing &&
        x < last.x + last.width + casing &&
        Math.abs(y) < last.height / 2 + casing
    );
}

/** The share of each step that no later route covers, the least visible first. What covers a step may be drawn in another way than the step. */
function visibleSteps(
    routes: Drawn[],
    scale = 1,
    covering = routes,
): { step: string; share: number }[] {
    return routes
        .flatMap((drawn, index) => {
            // Lines do not cross, so only one from the same station can lie on a step.
            const later = covering
                .slice(index + 1)
                .filter(({ route }) =>
                    [route.from, route.to].some((id) =>
                        [drawn.route.from, drawn.route.to].includes(id),
                    ),
                );

            return drawn.steps.map(({ x, width, height }, step) => {
                const points = Array.from({ length: 60 * 30 }, (_, cell) => {
                    const along = x + ((cell % 60) + 0.5) * (width / 60);
                    const across =
                        (Math.floor(cell / 60) + 0.5) * (height / 30) -
                        height / 2;

                    return {
                        x:
                            drawn.start.x +
                            along * Math.cos(drawn.angle) -
                            across * Math.sin(drawn.angle),
                        y:
                            drawn.start.y +
                            along * Math.sin(drawn.angle) +
                            across * Math.cos(drawn.angle),
                    };
                });
                const seen = points.filter(
                    (point) =>
                        !later.some((route) =>
                            covers(route, point, CASING / scale),
                        ),
                );

                return {
                    step: `${drawn.route.id} ${step + 1}`,
                    share: seen.length / points.length,
                };
            });
        })
        .sort((a, b) => a.share - b.share);
}

describe('where the routes lie', () => {
    // The ring has a radius of 13.5, so 5.5 units show between it and the line.
    it('starts and ends each line 19 units from the middle of its stations', () => {
        const routes = drawnRoutes(draw());

        expect(routes).toHaveLength(86);

        for (const drawn of routes) {
            const [from, to] = [drawn.route.from, drawn.route.to].map((id) =>
                alongAndAcross(drawn, findStation(map, id)),
            );
            const last = drawn.steps.at(-1)!;

            expect(from.x).toBeCloseTo(-19);
            expect(to.x - last.x - last.width).toBeCloseTo(19);
        }
    });

    /** How far a line is from the straight one between its stations. Positive is the side of a -b line. */
    function across(id: string): number {
        const route = findRoute(map, id);
        const { x, y } = findStation(map, route.from);

        return -alongAndAcross(drawnRoute(draw(), id), { x, y }).y;
    }

    it('has parallel lines 10 units to each side, and every other line straight between its stations', () => {
        expect(
            map.routes
                .filter(({ id, parallel }) => {
                    const side =
                        parallel === null ? 0 : id.endsWith('-a') ? -10 : 10;

                    return Math.abs(across(id) - side) > 0.001;
                })
                .map(({ id }) => id),
        ).toEqual([]);
    });

    /** Where the drawn line of a route starts and ends. */
    function endsOf({ start, angle, steps }: Drawn): [Point, Point] {
        const length = steps.at(-1)!.x + steps.at(-1)!.width;

        return [
            start,
            {
                x: start.x + length * Math.cos(angle),
                y: start.y + length * Math.sin(angle),
            },
        ];
    }

    it('lets no two drawn lines cross', () => {
        const lines = drawnRoutes(draw()).map((drawn) => ({
            id: drawn.route.id,
            ends: endsOf(drawn),
        }));
        const side = ([a, b]: [Point, Point], { x, y }: Point) =>
            Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x));
        const parts = (line: [Point, Point], [a, b]: [Point, Point]) =>
            side(line, a) * side(line, b) <= 0;

        expect(lines).toHaveLength(86);
        expect(
            lines.flatMap((one, index) =>
                lines
                    .slice(index + 1)
                    .filter(
                        (other) =>
                            parts(one.ends, other.ends) &&
                            parts(other.ends, one.ends),
                    )
                    .map((other) => `${one.id} and ${other.id}`),
            ),
        ).toEqual([]);
    });

    it('keeps every drawn line 40 units from the stations it does not serve', () => {
        expect(
            drawnRoutes(draw()).flatMap((drawn) => {
                const [, end] = endsOf(drawn);
                const length = alongAndAcross(drawn, end).x;

                return map.stations
                    .filter(({ id, x, y }) => {
                        const at = alongAndAcross(drawn, { x, y });
                        const beyond =
                            at.x - Math.min(Math.max(at.x, 0), length);

                        return (
                            id !== drawn.route.from &&
                            id !== drawn.route.to &&
                            Math.hypot(beyond, at.y) < 40
                        );
                    })
                    .map(({ id }) => `${drawn.route.id} at ${id}`);
            }),
        ).toEqual([]);
    });

    // The narrowest is between the routes from Axel Dahlströms torg to Sahlgrenska and to Mölndal.
    it('has at least 14.3 degrees between two lines at a station', () => {
        const angles = map.stations.flatMap((station) => {
            const directions = [
                ...new Set(
                    map.routes
                        .filter(({ from, to }) =>
                            [from, to].includes(station.id),
                        )
                        .map(({ from, to }) =>
                            from === station.id ? to : from,
                        ),
                ),
            ]
                .map((id) => {
                    const { x, y } = findStation(map, id);

                    return {
                        id,
                        angle:
                            (Math.atan2(y - station.y, x - station.x) * 180) /
                            Math.PI,
                    };
                })
                .sort((a, b) => a.angle - b.angle);

            return directions.length < 2
                ? []
                : directions.map(({ id, angle }, index) => {
                      const next = directions[(index + 1) % directions.length];

                      return {
                          between: `${id} and ${next.id} at ${station.id}`,
                          angle: (next.angle - angle + 360) % 360,
                      };
                  });
        });

        expect(angles.length).toBeGreaterThan(100);
        expect(angles.filter(({ angle }) => angle < 14.3)).toEqual([]);
        expect(
            angles.filter(({ angle }) => angle < 30).length,
        ).toBeLessThanOrEqual(11);
    });

    it('has every line in the same place in both views', () => {
        const places = (scale: number) =>
            drawnRoutes(draw({ scale })).map(({ start, angle }) => ({
                start,
                angle,
            }));

        expect(places(0.5)).toHaveLength(86);
        expect(places(0.5)).toEqual(places(1));
    });

    it.each([
        'jarntorget-brunnsparken-a',
        'jarntorget-brunnsparken-b',
        'sankt-sigfrids-plan-molndal',
    ])('finds %s with a tap on the middle of its drawn line', (id) => {
        // At this scale a tap reaches one unit, which is nearer than any other line.
        const { onTapRoutes, onTapEmpty } = tapAt(
            middleOfLine(drawnRoute(draw(), id)),
            22,
        );

        expect(onTapRoutes).toHaveBeenCalledExactlyOnceWith([
            findRoute(map, id),
        ]);
        expect(onTapEmpty).not.toHaveBeenCalled();
    });
});

describe('a tap on the board', () => {
    it('on a station names only that, although its routes are near too', () => {
        const told = tapAt(findStation(map, 'molndal'), 1);

        expect(told.onTapStation).toHaveBeenCalledExactlyOnceWith('molndal');
        expect(told.onTapRoutes).not.toHaveBeenCalled();
        expect(told.onTapEmpty).not.toHaveBeenCalled();
    });

    it('on the empty map says so, and names no route', () => {
        const told = tapAt({ x: 1190, y: 790 }, 1);

        expect(told.onTapEmpty).toHaveBeenCalledOnce();
        expect(told.onTapStation).not.toHaveBeenCalled();
        expect(told.onTapRoutes).not.toHaveBeenCalled();
    });
});

describe('the steps of the routes', () => {
    // 0.75 is the smallest scale of the detail view, where the edge of a bed is widest.
    // All steps show at least 60 percent there but four: two between Korsvägen and Mölndal, one from Klippan to Järntorget and one from Varmfrontsgatan to Hjalmar Brantingsplatsen.
    it.each([
        [0.75, 0.49],
        [1, 0.53],
    ])(
        'shows, at scale %d and with every route free, a share of at least %d of every step',
        (scale, least) => {
            const steps = visibleSteps(drawnRoutes(draw({ scale })), scale);

            expect(steps).toHaveLength(
                map.routes.reduce((sum, { length }) => sum + length, 0),
            );
            expect(steps.filter(({ share }) => share < least)).toEqual([]);
        },
    );

    // Shows that the measure above sees a covered step, and that the order of drawing counts.
    it('would show less of a step with the longest routes on top', () => {
        const routes = drawnRoutes(draw());
        const [worst] = visibleSteps(routes);
        const [worstReversed] = visibleSteps(routes.toReversed());

        expect(worstReversed.share).toBeLessThan(worst.share);
    });

    it.each([
        ['the detail view', 1, 11],
        ['the overview', 0.5, 12],
    ])(
        'lays as many steps as the route is long on one bed in %s',
        (_, scale, height) => {
            const routes = drawnRoutes(draw({ scale }));

            expect(routes).toHaveLength(86);

            for (const { route, markup, steps } of routes) {
                expect(
                    markup.match(/<rect[^>]*stroke-\(--color-strip\)/g),
                ).toHaveLength(1);
                expect(steps).toHaveLength(route.length);
                expect(steps.every((step) => step.height === height)).toBe(
                    true,
                );
                expect(markup.indexOf(STRIP)).toBeLessThan(
                    markup.indexOf('--color-type-'),
                );
            }
        },
    );

    it.each([
        ['the detail view', 1],
        ['the overview', 0.27],
    ])('shows 2 px of the bed round the steps in %s', (_, scale) => {
        const routes = drawnRoutes(draw({ scale }));

        expect(routes).toHaveLength(86);

        for (const { markup, steps } of routes) {
            const [bed] = markup.match(BED)!;

            // The line lies half inside the edge of the bed, which is also the edge of the steps.
            expect(numberIn(bed, 'height')).toBe(steps[0].height);
            expect(numberIn(bed, 'stroke-width')).toBe(2 * CASING);
            expect(bed).toContain('vector-effect="non-scaling-stroke"');
        }
    });

    it('lays a claimed route on a bed, and leaves a closed one without', () => {
        const html = draw({ claimed: [PICKED] });
        const claimed = drawnRoute(html, PICKED);
        const closed = drawnRoute(html, BESIDE);

        expect(claimed.steps).toEqual([]);
        expect(claimed.markup).toContain(STRIP);
        expect(claimed.markup).toContain('fill="var(--color-player-1)"');
        expect(closed.steps).toEqual([]);
        expect(closed.markup).not.toContain(STRIP);
        expect(closed.markup).not.toContain('data-piece');
        expect(closed.markup).toMatch(
            /<line[^>]*stroke-dasharray="6 6"[^>]*class="stroke-on-board"/,
        );
    });
});

describe('the pieces of a claimed route', () => {
    const everyRoute = map.routes.map(({ id }) => id);
    /** Nothing closes, so that both lines of a pair can be claimed. */
    const open = { ...rules, closedParallelSeats: 1 };
    const full = (scale: number, owner?: number) =>
        draw({ scale, claimed: everyRoute, owner, boardRules: open });

    const bedIn = (markup: string): string => markup.match(BED)![0];

    const shadowsIn = (markup: string): string[] =>
        markup.match(/<rect[^>]*var\(--shade\)[^>]*>/g) ?? [];

    /** A way inside the group of a route, as it goes on the screen. */
    const onScreen = ({ angle }: Drawn, { x, y }: Point): Point => ({
        x: x * Math.cos(angle) - y * Math.sin(angle),
        y: x * Math.sin(angle) + y * Math.cos(angle),
    });

    it.each(
        [0.75, 1, 1.5].flatMap((scale) => [
            ['yours', 0, 12, scale] as const,
            ['those of another player', 1, 9, scale] as const,
        ]),
    )(
        'are as many as the route is long, and for %s (seat %d) %d units wide and painted in pixels at scale %d',
        (_, owner, height, scale) => {
            const routes = drawnRoutes(full(scale, owner));

            expect(routes).toHaveLength(86);

            for (const { route, markup } of routes) {
                const pieces = [
                    ...markup.matchAll(/<g data-piece="">.*?(<svg[^>]*>)/g),
                ].map(([, svg]) => svg);

                expect(pieces).toHaveLength(route.length);
                expect(numberIn(bedIn(markup), 'height')).toBe(height);
                expect(
                    shadowsIn(markup).map((tag) => numberIn(tag, 'height')),
                ).toEqual(pieces.map(() => height));

                for (const svg of pieces) {
                    const [width, painted] = svg
                        .match(/viewBox="0 0 (\S+) (\S+)"/)!
                        .slice(1)
                        .map(Number);

                    expect(numberIn(svg, 'height')).toBe(height);
                    expect(numberIn(svg, 'y')).toBe(-height / 2);
                    expect(width).toBeCloseTo(numberIn(svg, 'width') * scale);
                    expect(painted).toBeCloseTo(height * scale);
                }
            }
        },
    );

    // Yours are the widest, so a route hides most of what lies under it when it is yours. That makes this the worst mix of owners, whoever the others are.
    it.each([
        [0.75, 'a free step', undefined, 0.45],
        [0.75, 'a piece of yours', 0, 0.45],
        [0.75, 'a piece of another player', 1, 0.45],
        [1, 'a free step', undefined, 0.5],
        [1, 'a piece of yours', 0, 0.5],
        [1, 'a piece of another player', 1, 0.5],
    ])(
        'leave visible, at scale %d and when they are all yours, of %s (seat %s) a share of at least %d',
        (scale, _, owner, least) => {
            const pieces = (seat: number) =>
                drawnRoutes(full(scale, seat)).map((drawn) => ({
                    ...drawn,
                    steps: [
                        ...drawn.markup.matchAll(
                            /<g data-piece="">.*?(<svg[^>]*>)/g,
                        ),
                    ].map(([, piece]) => ({
                        x: numberIn(piece, 'x'),
                        width: numberIn(piece, 'width'),
                        height: numberIn(piece, 'height'),
                    })),
                }));
            const steps = visibleSteps(
                owner === undefined
                    ? drawnRoutes(draw({ scale }))
                    : pieces(owner),
                scale,
                pieces(0),
            );

            expect(steps).toHaveLength(
                map.routes.reduce((sum, { length }) => sum + length, 0),
            );
            expect(steps.filter(({ share }) => share < least)).toEqual([]);
        },
    );

    it('have the colour of their owner and no pattern, for all five', () => {
        for (const owner of [0, 1, 2, 3, 4]) {
            const { markup } = drawnRoute(
                draw({ claimed: [PICKED], owner }),
                PICKED,
            );

            expect(
                markup.match(
                    new RegExp(`fill="var\\(--color-player-${owner}\\)"`, 'g'),
                ),
            ).toHaveLength(6);
            // The band of the fourth seat is a shape in this colour, and no pattern.
            expect(markup).not.toMatch(/<pattern|fill-key/);
        }
    });

    it.each([
        ['the detail view', 1],
        ['the overview', 0.5],
    ])(
        'are at 60 percent for every other player and at full strength for you, on a bed that is never dimmed, in %s',
        (_, scale) => {
            const routeOf = (owner: number) =>
                drawnRoute(draw({ scale, claimed: [PICKED], owner }), PICKED)
                    .markup;

            expect(routeOf(0)).toContain('data-piece');
            expect(routeOf(0)).not.toContain('opacity-');

            for (const owner of [1, 2, 3, 4]) {
                const markup = routeOf(owner);
                const dimmed = groupAt(
                    markup,
                    markup.indexOf('<g class="opacity-60"'),
                );

                expect(dimmed.match(/data-piece/g)).toHaveLength(
                    markup.match(/data-piece/g)!.length,
                );
                expect(dimmed).not.toContain(STRIP);
                // The fall ends at the strength of the piece itself, so that must be full.
                expect(dimmed).not.toMatch(/data-piece=""[^>]*opacity/);
            }
        },
    );

    it('are yours by your own seat, also when you are not the first', () => {
        const heightFor = (owner: number, viewer: number) =>
            numberIn(
                bedIn(
                    drawnRoute(
                        draw({ claimed: [PICKED], owner, viewer }),
                        PICKED,
                    ).markup,
                ),
                'height',
            );

        expect(heightFor(2, 2)).toBe(12);
        expect(heightFor(0, 2)).toBe(9);
    });

    it('are one unbroken bar in the overview, where a free route has steps', () => {
        const free = drawnRoutes(draw({ scale: 0.27 }));

        expect(free.map(({ steps }) => steps.length)).toEqual(
            free.map(({ route }) => route.length),
        );

        for (const owner of [0, 1, 2, 3, 4]) {
            const routes = drawnRoutes(full(0.27, owner));

            expect(routes).toHaveLength(86);

            for (const { markup } of routes) {
                const bars = markup.match(/<rect[^>]* data-piece=""[^>]*>/g)!;
                const bed = bedIn(markup);

                expect(bars).toHaveLength(1);
                expect(bars[0]).toContain(
                    `fill="var(--color-player-${owner})"`,
                );
                expect(numberIn(bed, 'height')).toBe(owner === 0 ? 12 : 8);

                for (const side of ['y', 'width', 'height']) {
                    expect(numberIn(bars[0], side)).toBe(numberIn(bed, side));
                }

                expect(markup).not.toMatch(/<pattern|<svg|fill-key|stroke-key/);
                expect(shadowsIn(markup)).toEqual([]);
            }
        }
    });

    it('have their light side up, so those of routes from right to left are mirrored', () => {
        const routes = drawnRoutes(full(1));
        const isMirrored = ({ markup }: Drawn) =>
            markup.includes('scale(1 -1)');

        expect(
            routes
                .filter(isMirrored)
                .map(({ route }) => route.id)
                .toSorted(),
        ).toEqual(
            map.routes
                .filter(
                    ({ from, to }) =>
                        findStation(map, to).x < findStation(map, from).x,
                )
                .map(({ id }) => id)
                .toSorted(),
        );
        expect(
            routes.filter(
                (drawn) =>
                    onScreen(drawn, { x: 0, y: isMirrored(drawn) ? 1 : -1 })
                        .y >= 0,
            ),
        ).toEqual([]);
    });

    it('have shadows that fall the same way on the screen, under all pieces of the route', () => {
        for (const scale of [0.75, 1.5]) {
            for (const drawn of drawnRoutes(full(scale))) {
                const { route, markup } = drawn;
                const shadows = shadowsIn(markup);
                const [svg] = markup.match(/<svg[^>]*>/)!;
                const { x, y } = onScreen(drawn, {
                    x: numberIn(shadows[0], 'x') - numberIn(svg, 'x'),
                    y: numberIn(shadows[0], 'y') - numberIn(svg, 'y'),
                });

                expect(shadows).toHaveLength(route.length);
                expect(markup.lastIndexOf('var(--shade)')).toBeLessThan(
                    markup.indexOf('data-piece'),
                );
                // One to the right for two down, in pixels.
                expect(x * scale).toBeCloseTo(2);
                expect(y * scale).toBeCloseTo(4);
            }
        }
    });

    it.each([0.3, 0.5, 0.74])(
        'have markers that touch no station and no other marker at scale %d, with all routes claimed',
        (scale) => {
            const markers = markersIn(full(scale));

            expect(markers.length).toBeGreaterThan(25);
            expect(
                markers.filter(
                    (one, index) =>
                        map.stations.some(
                            ({ x, y }) =>
                                Math.hypot(one.x - x, one.y - y) <
                                one.radius + 13.5,
                        ) ||
                        markers
                            .slice(index + 1)
                            .some(
                                (other) =>
                                    Math.hypot(
                                        one.x - other.x,
                                        one.y - other.y,
                                    ) <
                                    one.radius + other.radius,
                            ),
                ),
            ).toEqual([]);
        },
    );

    it('have a marker on every route in the detail view', () => {
        const markers = markersIn(full(0.75));

        expect(markers).toHaveLength(86);
        expect(markers.every(({ radius }) => radius === 10)).toBe(true);
    });
});

/** The middle and the radius of every owner's marker. */
function markersIn(html: string): (Point & { radius: number })[] {
    return [...signsIn(html).matchAll(/<svg viewBox="0 0 24 24"[^>]*>/g)].map(
        ([marker]) => {
            const radius = numberIn(marker, 'width') / 2;

            return {
                x: numberIn(marker, 'x') + radius,
                y: numberIn(marker, 'y') + radius,
                radius,
            };
        },
    );
}

/** The part of the drawing that holds the owners' markers. */
function signsIn(html: string): string {
    return html.match(/<g data-signs="".*?<\/g>/)![0];
}

describe('the signs of the routes', () => {
    const everyRoute = map.routes.map(({ id }) => id);
    /** Nothing closes, so that both lines of a pair can be claimed. */
    const full = (scale: number) =>
        draw({
            scale,
            claimed: everyRoute,
            boardRules: { ...rules, closedParallelSeats: 1 },
        });

    it.each([
        ['the detail view', 1],
        ['the overview', 0.5],
    ])('gives no free route a number or an icon in %s', (_, scale) => {
        const html = draw({ scale, picked: PICKED, claimable: [PICKED] });
        const routes = drawnRoutes(html);

        expect(routes).toHaveLength(86);
        expect(signsIn(html)).not.toMatch(/<(svg|text)\b/);
        expect(
            routes.filter(({ markup }) => /<(svg|text)\b/.test(markup)),
        ).toEqual([]);
    });

    it('has the marker of the owner stand on the drawn line of its route', () => {
        const html = full(0.75);
        const markers = markersIn(html);
        const away = map.routes.map(
            ({ id }, index) =>
                alongAndAcross(drawnRoute(html, id), markers[index]).y,
        );

        expect(away).toHaveLength(86);
        expect(away.filter((y) => Math.abs(y) > 0.001)).toEqual([]);
    });

    // So that the steps can be counted. A marker that hid the space between two of them would make them one.
    it('leaves both ends of the step under a marker visible, or stands between two steps that are too short for it', () => {
        // A claimed route has pieces, so the steps are read from the free board.
        const free = draw({ scale: 0.75 });
        const markers = markersIn(full(0.75));
        const hidden = map.routes.flatMap(({ id }, index) => {
            const drawn = drawnRoute(free, id);
            const middle = alongAndAcross(drawn, markers[index]).x;
            // The marker and one unit beside it.
            const reach = markers[index].radius + 1;
            const touched = drawn.steps.filter(
                ({ x, width }) =>
                    x < middle + reach && x + width > middle - reach,
            );
            const before = middle - reach - touched[0].x;
            const last = touched.at(-1)!;
            const after = last.x + last.width - middle - reach;

            if (touched.length === 1) {
                return before > 0.9 && after > 0.9 ? [] : [id];
            }

            // With one or two steps nothing else on the route would tell how many there are.
            return drawn.steps.length > 2 &&
                touched.length === 2 &&
                last.width < 2 * reach + 2 &&
                before >= 6 &&
                after >= 6
                ? []
                : [id];
        });

        expect(markers).toHaveLength(86);
        expect(hidden).toEqual([]);
    });

    it('lets the pointer through to the route under a marker', () => {
        expect(signsIn(draw())).toMatch(/^<g[^>]*pointer-events-none/);
    });
});

describe('the marks of a route', () => {
    it('gives a picked route a whole white line, and one that was just claimed a dashed one', () => {
        const html = draw({ claimed: ['jarntorget-brunnsparken-a'] });
        const [newMarkup] = html.match(
            /<g data-last-move="jarntorget-brunnsparken-a".*?<\/g>/,
        )!;
        const pickedMarkup = drawnRoute(
            draw({ picked: PICKED }),
            PICKED,
        ).markup;
        const lines = (markup: string) =>
            markup.match(/<rect[^>]*stroke-white[^>]*>/g)!;

        expect(lines(newMarkup)).toHaveLength(1);
        expect(lines(newMarkup)[0]).toContain('stroke-dasharray');
        expect(lines(pickedMarkup)).toHaveLength(1);
        expect(lines(pickedMarkup)[0]).not.toContain('stroke-dasharray');

        for (const markup of [newMarkup, pickedMarkup]) {
            expect(markup.indexOf('stroke-white')).toBeLessThan(
                markup.indexOf('stroke-key'),
            );
        }

        expect(pickedMarkup.indexOf('stroke-key')).toBeLessThan(
            pickedMarkup.indexOf(STRIP),
        );
        expect(html.indexOf(newMarkup)).toBeLessThan(
            html.indexOf('data-route'),
        );
        expect(
            draw({
                claimed: ['jarntorget-brunnsparken-a'],
                picked: 'jarntorget-brunnsparken-a',
            }),
        ).not.toContain('data-last-move');
    });

    it.each([
        ['the detail view', 1],
        ['the overview', 0.5],
    ])('has the mark of the last move as wide as its bed in %s', (_, scale) => {
        const html = draw({ scale, claimed: [PICKED] });
        const [mark] = html.match(/<rect[^>]*stroke-white[^>]*>/)!;
        const [bed] = drawnRoute(html, PICKED).markup.match(BED)!;

        expect(numberIn(mark, 'height')).toBe(numberIn(bed, 'height'));
    });

    it.each([
        ['yours in the detail view', 0, 1, 12],
        ["another player's in the detail view", 1, 1, 9],
        ['yours in the overview', 0, 0.5, 12],
        ["another player's in the overview", 1, 0.5, 8],
    ])(
        'has the mark of a picked route as wide as its pieces, for %s',
        (_, owner, scale, height) => {
            const { markup } = drawnRoute(
                draw({ scale, claimed: [PICKED], owner, picked: PICKED }),
                PICKED,
            );
            const lines = markup.match(
                /<rect[^>]*(?:stroke-white|stroke-key fill-key|fill-key stroke-key)[^>]*>/g,
            )!;

            expect(lines.map((line) => numberIn(line, 'height'))).toEqual([
                height,
                height,
            ]);
        },
    );

    it('marks no other route', () => {
        expect(draw()).not.toContain('stroke-key');
    });

    it('never draws the last-move mark over the steps of a parallel route', () => {
        const pairs = map.routes.filter(({ parallel }) => parallel !== null);
        // Both lines of a pair stay open.
        const open = { ...rules, closedParallelSeats: 1 };

        expect(pairs.length).toBeGreaterThan(0);

        for (const { id } of pairs) {
            const free = id.replace(/.$/, (end) => (end === 'a' ? 'b' : 'a'));
            const html = draw({ scale: 0.27, claimed: [id], boardRules: open });
            const { route, markup, steps } = drawnRoute(html, free);
            const firstStep =
                html.indexOf(markup) + markup.indexOf('--color-type-');

            expect(steps).toHaveLength(route.length);
            expect(html).toContain('stroke-key');
            expect(html.lastIndexOf('stroke-key')).toBeLessThan(firstStep);
        }
    });
});

describe('the dark lines outside the white ones', () => {
    const LAST = 'jarntorget-brunnsparken-a';
    const BESIDE_LAST = 'jarntorget-brunnsparken-b';

    /** Each dark line: its route, where its bed starts, and the line. */
    const darkLines = (html: string) =>
        [
            ...html.matchAll(
                /<g data-dark-line="([^"]*)" (transform="[^"]*")>(<rect[^>]*>)<\/rect><\/g>/g,
            ),
        ].map(([, id, place, line]) => ({ id, place, line }));

    const widestWhite = (markup: string) =>
        markup.match(/<rect[^>]*stroke-white[^>]*>/)![0];

    it.each([
        ['a picked route', 1, { picked: PICKED }],
        ['a picked route on the whole map', 0.27, { picked: PICKED }],
        ['a picked route of yours', 1, { picked: PICKED, owner: 0 }],
        [
            'a picked route of another player',
            0.27,
            { picked: PICKED, owner: 1 },
        ],
        ['the last move', 1, { owner: 1 }],
        ['the last move on the whole map', 0.27, { owner: 1 }],
        [
            'a route you can claim on the whole map',
            0.27,
            { claimable: [PICKED] },
        ],
    ])('show 1.5 px, whole, round %s at scale %d', (_, scale, marks) => {
        const html = draw({
            ...marks,
            scale,
            claimed: 'owner' in marks ? [PICKED] : [],
        });
        const [dark, ...others] = darkLines(html);
        const white = widestWhite(html);

        expect(others).toEqual([]);
        expect(dark.id).toBe(PICKED);
        expect(drawnRoute(html, PICKED).markup).toContain(dark.place);
        expect(dark.line).toContain(`fill-none ${STRIP}`);
        expect(dark.line).toContain('vector-effect="non-scaling-stroke"');
        expect(dark.line).not.toContain('stroke-dasharray');
        expect(
            (numberIn(dark.line, 'stroke-width') -
                numberIn(white, 'stroke-width')) /
                2,
        ).toBe(1.5);

        for (const side of ['y', 'width', 'height']) {
            expect(numberIn(dark.line, side)).toBe(numberIn(white, side));
        }
    });

    it.each([0.27, 0.5, 1])(
        'lie under every white line and every step at scale %d, so that none covers a parallel route',
        (scale) => {
            const html = draw({
                scale,
                claimed: [LAST],
                claimable: [BESIDE_LAST, PICKED, BESIDE],
                picked: PICKED,
                boardRules: { ...rules, closedParallelSeats: 1 },
            });

            expect(
                darkLines(html)
                    .map(({ id }) => id)
                    .toSorted(),
            ).toEqual(
                scale < 0.75
                    ? [LAST, BESIDE_LAST, PICKED, BESIDE]
                    : [LAST, PICKED],
            );
            expect(html.lastIndexOf('data-dark-line')).toBeLessThan(
                html.search(/stroke-white|stroke="white"|data-route/),
            );
        },
    );

    it('are not there without a white one', () => {
        // In the detail view the white lines lie on the bed, round each step.
        expect(darkLines(draw({ claimable: [PICKED] }))).toEqual([]);
        expect(darkLines(draw({ scale: 0.27 }))).toEqual([]);
    });
});

describe('the lines of the trips', () => {
    const tripLines = (html: string) =>
        [...html.matchAll(/<line[^>]*>/g)].map(([line]) => line);
    const marked = (ids: string[], hasLine: boolean) =>
        map.trips
            .filter(({ id }) => ids.includes(id))
            .map((trip) => ({ trip, letter: 'A', hasLine }));

    /** Every line in sky lies right on a wider dark one between the same places. */
    function expectOnDark(lines: string[]) {
        const places = (line: string) =>
            [...line.matchAll(/ ([xy][12])="([^"]*)"/g)].map(
                ([, name, value]) => [name, value],
            );
        const sky = lines.filter((line) => line.includes('stroke-game-sky'));

        expect(sky.length).toBeGreaterThan(0);

        for (const line of sky) {
            const under = lines[lines.indexOf(line) - 1];

            expect(under).toContain(STRIP);
            expect(under).not.toContain('stroke-dasharray');
            expect(places(under)).toEqual(places(line));
            expect(
                numberIn(under, 'stroke-width') -
                    numberIn(line, 'stroke-width'),
            ).toBeGreaterThanOrEqual(2);
        }
    }

    it('are sky on a dark line', () => {
        expectOnDark(tripLines(draw({ trips: marked(['t22'], true) })));
    });

    it('go under the names of the areas, which keep their pale edge there', () => {
        const html = draw({ trips: marked(['t22'], true) });

        expect(html.indexOf('LUNDBY')).toBeGreaterThan(
            html.lastIndexOf('stroke-game-sky'),
        );
    });

    it('are the same from a pin that had to move, as at Lindholmen with three trips', () => {
        const lines = tripLines(
            draw({ scale: 0.75, trips: marked(['t09', 't14', 't18'], false) }),
        );

        expectOnDark(lines);
    });

    // The plate is 202 units wide and 96 high.
    it.each([0.5, 0.6])(
        'have pins at Vårväderstorget that leave the sign free at scale %d',
        (scale) => {
            const html = draw({ scale, trips: marked(['t20', 't22'], true) });
            const pins = [
                ...html.matchAll(/scale\(\S+\) translate\((\S+) (\S+)\)/g),
            ].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

            expect(pins).toHaveLength(4);
            expect(
                pins.filter(({ x, y }) => {
                    const beside = Math.max(
                        SIGN.x * scale - x,
                        0,
                        x - (SIGN.x + 202) * scale,
                    );
                    const below = Math.max(
                        SIGN.y * scale - y,
                        0,
                        y - (SIGN.y + 96) * scale,
                    );

                    return Math.hypot(beside, below) < 12;
                }),
            ).toEqual([]);
        },
    );
});

describe('the stations', () => {
    const stationMark = (html: string, id: string) =>
        groupAt(html, html.indexOf(`<g data-station-mark="${id}"`));
    const circles = (markup: string) => markup.match(/<circle[^>]*>/g)!;

    it('are copper with a dark ring, as large as they were', () => {
        const [ring, copper, ...others] = circles(
            stationMark(draw(), 'korsvagen'),
        );

        expect(numberIn(ring, 'r')).toBe(13.5);
        expect(ring).toContain('fill-(--color-strip)');
        expect(numberIn(copper, 'r')).toBeLessThan(12);
        expect(copper).toContain('fill-(--color-copper)');
        expect(others).toEqual([]);
    });

    it('have a sky ring with a dark edge when picked, which stays off the routes', () => {
        const [picked] = circles(
            stationMark(draw({ station: 'korsvagen' }), 'korsvagen'),
        );

        expect(picked).toContain('fill-game-sky');
        expect(picked).toContain(STRIP);
        expect(
            numberIn(picked, 'r') + numberIn(picked, 'stroke-width') / 2,
        ).toBeLessThanOrEqual(19);
    });
});

describe('the names on the map', () => {
    it('are ink with a pale edge, of stations and of areas', () => {
        const html = draw();
        const texts = [
            ...html.matchAll(/<text[^>]*data-station=[^>]*>/g),
            ...html.matchAll(/<g[^>]*>(?=<text[^>]*><tspan[^>]*>HISINGEN)/g),
        ].map(([tag]) => tag);

        expect(texts).toHaveLength(35);

        for (const tag of texts) {
            expect(tag).toContain('fill-on-board stroke-(--color-name-edge)');
            expect(tag).toContain('paint-order="stroke"');
            expect(numberIn(tag, 'stroke-width')).toBe(5);
        }
    });
});

describe('the routes you can claim', () => {
    const claimable = [PICKED, BESIDE];
    /** The smallest board, on a phone. */
    const PHONE = 0.27;

    /** The white lines round whole routes: the route, where its bed starts, and the line. */
    function claimLines(
        html: string,
    ): [id: string, place: string, line: string][] {
        return [
            ...html.matchAll(
                /<g data-claim-line="([^"]*)" (transform="[^"]*")>(<rect[^>]*>)<\/rect><\/g>/g,
            ),
        ].map(([, id, place, line]) => [id, place, line]);
    }

    const whiteSteps = (html: string, id: string) =>
        drawnRoute(html, id).markup.match(
            /<rect[^>]* fill="var\(--color-type-[^>]* stroke="white"/g,
        ) ?? [];

    it('have a white line round each step in the detail view', () => {
        const html = draw({ claimable });

        expect(whiteSteps(html, PICKED)).toHaveLength(6);
        expect(whiteSteps(html, 'sankt-sigfrids-plan-molndal')).toEqual([]);
        expect(claimLines(html)).toEqual([]);
    });

    it('have one white line round the bed in the overview, and none round the steps', () => {
        const html = draw({ scale: PHONE, claimable });
        const lines = claimLines(html);

        expect(lines.map(([id]) => id).toSorted()).toEqual(claimable);

        for (const [id, place, line] of lines) {
            const { markup } = drawnRoute(html, id);
            const [bed] = markup.match(BED)!;

            expect(whiteSteps(html, id)).toEqual([]);
            expect(markup).toContain(place);
            expect(line).toContain('stroke-white');
            expect(line).toContain('vector-effect="non-scaling-stroke"');
            // Half of each stroke lies outside the bed, so this is what shows outside the dark edge.
            expect(
                (numberIn(line, 'stroke-width') -
                    numberIn(bed, 'stroke-width')) /
                    2,
            ).toBe(1.5);

            for (const side of ['y', 'width', 'height']) {
                expect(numberIn(line, side)).toBe(numberIn(bed, side));
            }
        }
    });

    it('do not cover the steps of each other in the overview', () => {
        const html = draw({ scale: PHONE, claimable });
        const pair = drawnRoutes(html).filter(({ route }) =>
            claimable.includes(route.id),
        );

        const marked = draw({
            scale: PHONE,
            claimable,
            claimed: ['jarntorget-brunnsparken-a'],
        });

        expect(marked.lastIndexOf('data-last-move')).toBeLessThan(
            marked.indexOf('data-claim-line'),
        );
        // Under every route, so only a bed can cover a step.
        expect(html.lastIndexOf('data-claim-line')).toBeLessThan(
            html.indexOf('data-route'),
        );
        expect(
            visibleSteps(pair, PHONE).filter(({ share }) => share < 1),
        ).toEqual([]);
    });

    it('have another mark in the overview than a picked route and one that was just claimed', () => {
        const [[, , line]] = claimLines(
            draw({ scale: PHONE, claimable: [PICKED] }),
        );
        const { markup } = drawnRoute(
            draw({ scale: PHONE, claimable: [PICKED], picked: PICKED }),
            PICKED,
        );
        const [pickedLine] = markup.match(/<rect[^>]*stroke-white[^>]*>/)!;

        // The picked mark lies outside this line and hides it. The last-move mark is dashed.
        expect(numberIn(line, 'stroke-width')).toBeLessThan(
            numberIn(
                markup.match(/<rect[^>]*stroke-key[^>]*>/)![0],
                'stroke-width',
            ),
        );
        expect(numberIn(pickedLine, 'stroke-width')).toBeGreaterThan(
            numberIn(line, 'stroke-width'),
        );
        expect(line).not.toContain('stroke-dasharray');
    });
});

describe('the shade over the board', () => {
    /** The one shade that is as large as the map. */
    function boardShade(html: string): { tag: string; at: number } {
        const { 0: tag, index } = html.match(
            /<rect[^>]*width="1200"[^>]*fill-shade-down[^>]*>/,
        )!;

        return { tag, at: index! };
    }

    const isSeen = (tag: string) => !tag.includes('opacity-0');

    /** The routes and stations whose own shade is seen. */
    function clearStations(html: string): string[] {
        return [...html.matchAll(/<g data-station-mark="([^"]*)".*?<\/g>/g)]
            .filter(([markup]) => !isSeen(markup))
            .map(([, id]) => id);
    }

    it.each([null, PICKED])('is not seen while the lamp is up', (picked) => {
        const html = draw({ picked, claimable: [PICKED], claimed: [BESIDE] });

        expect(isSeen(boardShade(html).tag)).toBe(false);
        expect(clearStations(html)).toHaveLength(34);
        expect(
            signsIn(html)
                .match(/<rect[^>]*fill-shade-down[^>]*>/g)!
                .some(isSeen),
        ).toBe(false);
    });

    it('lies over the other routes and under the picked one', () => {
        const html = draw({ picked: PICKED, isShaded: true });
        const shade = boardShade(html);
        const routes = drawnRoutes(html);

        expect(isSeen(shade.tag)).toBe(true);
        // A tap or the pointer goes on to what lies under it.
        expect(shade.tag).toContain('pointer-events-none');
        expect(routes.at(-1)!.route.id).toBe(PICKED);
        expect(html.indexOf(routes.at(-2)!.markup)).toBeLessThan(shade.at);
        expect(html.indexOf(routes.at(-1)!.markup)).toBeGreaterThan(shade.at);
    });

    it('leaves the two stations and the marker of the picked route clear', () => {
        const html = draw({
            picked: PICKED,
            isShaded: true,
            claimed: map.routes.map(({ id }) => id),
            boardRules: { ...rules, closedParallelSeats: 1 },
        });
        const signs = signsIn(html).match(/<rect[^>]*fill-shade-down[^>]*>/g)!;

        expect(html.indexOf('data-station-mark')).toBeGreaterThan(
            boardShade(html).at,
        );
        expect(clearStations(html)).toEqual(['korsvagen', 'molndal']);
        expect(signs).toHaveLength(86);
        expect(signs.filter((tag) => !isSeen(tag))).toHaveLength(1);
    });

    it('leaves the names clear', () => {
        const html = draw({ picked: PICKED, isShaded: true });

        expect(html.indexOf('HISINGEN')).toBeGreaterThan(boardShade(html).at);
        expect(html.indexOf('data-station="korsvagen"')).toBeGreaterThan(
            html.lastIndexOf('data-station-mark'),
        );
    });
});

describe('the hover text of a route', () => {
    const textOf = (html: string, id: string) =>
        drawnRoute(html, id).markup.match(/<title>(.*?)<\/title>/s)![1];

    it('has the name, type, cars and points of a free route', () => {
        expect(textOf(draw(), PICKED)).toBe(
            'Korsvägen – Mölndal\nLine 4 · 6 cars · 15 points',
        );
    });

    it('says who claimed a route, and why the one beside it is closed', () => {
        const html = draw({ claimed: [PICKED] });

        expect(textOf(html, PICKED)).toMatch(/\nClaimed by Birgitta\.$/);
        expect(textOf(html, BESIDE)).toMatch(
            /\nClosed because Birgitta has the parallel route\.$/,
        );
    });
});

describe('the pins of the trips', () => {
    /** Where the pins of these trips stand, in pixels from the centre of the station they share. */
    function pins(from: string, count: number, isOverview: boolean): Point[] {
        const trips = Array.from({ length: count }, (_, index) => ({
            // The other end is no station, so only one end has pins.
            trip: { id: `t${index}`, from, to: 'nowhere', points: 5 },
            letter: 'A',
            hasLine: false,
        }));
        const { x, y } = findStation(map, from);

        return [
            ...renderToStaticMarkup(
                createElement(TripPins, {
                    trips,
                    map,
                    parallelShift: PARALLEL_SHIFT,
                    markers: new Map(),
                    scale: 1,
                    isOverview,
                }),
            ).matchAll(/translate\((\S+) (\S+)\)/g),
        ].map(([, left, top]) => ({ x: Number(left) - x, y: Number(top) - y }));
    }

    it.each([
        ['above', 'linneplatsen', 0, -20],
        ['below', 'molndal', 0, 20],
        ['to the right', 'chalmers', 20, 0],
        ['to the left', 'varmfrontsgatan', -20, 0],
        ['down to the right', 'stenpiren', 15, 15],
    ])(
        'stand %s %s in the detail view, and above it in the overview',
        (_, station, x, y) => {
            expect(pins(station, 1, false)).toEqual([{ x, y }]);
            expect(pins(station, 1, true)).toEqual([{ x: 0, y: -20 }]);
        },
    );

    it('go outwards from the station when there are several', () => {
        expect(pins('linneplatsen', 2, false).map(({ x }) => x)).toEqual([
            -12, 12,
        ]);
        expect(pins('varmfrontsgatan', 2, false).map(({ x }) => x)).toEqual([
            -20, -44,
        ]);
    });

    /** Where all pins of these trips stand, in pixels. */
    const allPins = (trips: Trip[], scale: number): Point[] =>
        [
            ...renderToStaticMarkup(
                createElement(TripPins, {
                    trips: trips.map((trip) => ({
                        trip,
                        letter: 'A',
                        hasLine: false,
                    })),
                    map,
                    parallelShift: PARALLEL_SHIFT,
                    markers: new Map(),
                    scale,
                    isOverview: scale < 0.75,
                }),
            ).matchAll(/translate\((\S+) (\S+)\)/g),
        ].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

    it.each([0.249, 0.3, 0.6, 0.75])(
        'never cover each other with five trips at scale %d',
        (scale) => {
            // Every five trips in a row, and every five that lie seven apart.
            const hands = map.trips.flatMap((_, start) =>
                [1, 7].map((step) =>
                    Array.from(
                        { length: 5 },
                        (__, index) =>
                            map.trips[
                                (start + index * step) % map.trips.length
                            ],
                    ),
                ),
            );
            const covering = hands.filter((trips) => {
                const places = allPins(trips, scale);

                expect(places).toHaveLength(10);

                return places.some(
                    (one, index) =>
                        one.x < 12 ||
                        one.y < 12 ||
                        one.x > 1200 * scale - 12 ||
                        one.y > 800 * scale - 12 ||
                        places
                            .slice(index + 1)
                            .some(
                                (other) =>
                                    Math.hypot(
                                        one.x - other.x,
                                        one.y - other.y,
                                    ) < 23.9,
                            ),
                );
            });

            expect(covering).toEqual([]);
        },
    );

    /** The whole board with the pins of these trips, and these routes claimed. */
    const drawPinned = (tripIds: string[], claimed: string[], scale: number) =>
        draw({
            scale,
            claimed,
            boardRules: { ...rules, closedParallelSeats: 1 },
            trips: map.trips
                .filter(({ id }) => tripIds.includes(id))
                .map((trip) => ({ trip, letter: 'A', hasLine: false })),
        });

    /** Where the pins on the whole board stand, in pixels. */
    const pinsIn = (html: string): Point[] =>
        [...html.matchAll(/scale\(\S+\) translate\((\S+) (\S+)\)/g)].map(
            ([, x, y]) => ({ x: Number(x), y: Number(y) }),
        );

    /** The owner's signs that a pin of these trips lies on, with these routes claimed. */
    function coveredSigns(
        tripIds: string[],
        claimed: string[],
        scale: number,
    ): Point[] {
        const html = drawPinned(tripIds, claimed, scale);
        const pins = pinsIn(html);

        expect(pins).toHaveLength(2 * tripIds.length);

        return markersIn(html).filter(({ x, y, radius }) =>
            pins.some(
                (pin) =>
                    Math.hypot(pin.x - x * scale, pin.y - y * scale) <
                    12 + radius * scale,
            ),
        );
    }

    it('leave the sign of the owner free, also when several pins stand close to it', () => {
        expect(
            coveredSigns(['t09', 't14', 't18'], ['stenpiren-jarntorget'], 0.75),
        ).toEqual([]);
    });

    it.each([0.75, 1])(
        'leave every sign free with all routes claimed and any trip at scale %d',
        (scale) => {
            const everyRoute = map.routes.map(({ id }) => id);

            expect(
                map.trips
                    .filter(
                        ({ id }) =>
                            coveredSigns([id], everyRoute, scale).length > 0,
                    )
                    .map(({ id }) => id),
            ).toEqual([]);
        },
    );

    // Moved aside there, the pin at Järntorget would stand on Stenpiren.
    it('stay in their place in the overview when a route is claimed', () => {
        const claimed = ['lundbystrand-hjalmar-brantingsplatsen'];
        const [free, taken] = [[], claimed].map((routes) =>
            pinsIn(drawPinned(['t02'], routes, 0.3)),
        );

        expect(free).toHaveLength(2);
        expect(taken).toEqual(free);
        expect(
            markersIn(drawPinned(['t02'], claimed, 0.3)).length,
        ).toBeGreaterThan(0);
    });

    it('stay on the map where they all stand close together', () => {
        const trips = ['t28', 't31', 't34'].map((id) =>
            map.trips.find((trip) => trip.id === id)!,
        );
        const places = allPins(trips, 0.3);

        expect(Math.max(...places.map(({ x }) => x))).toBeLessThanOrEqual(348);
        expect(Math.max(...places.map(({ y }) => y))).toBeLessThanOrEqual(228);
    });

    it('have a line to their station when they had to stand further away', () => {
        const markup = (trips: Trip[]) =>
            renderToStaticMarkup(
                createElement(TripPins, {
                    trips: trips.map((trip) => ({
                        trip,
                        letter: 'A',
                        hasLine: false,
                    })),
                    map,
                    parallelShift: PARALLEL_SHIFT,
                    markers: new Map(),
                    scale: 0.249,
                    isOverview: true,
                }),
            );

        expect(markup(map.trips.slice(0, 1))).not.toContain('<line');
        expect(markup(map.trips)).toContain('<line');
    });
});

describe('the lamp on a picked route', () => {
    it('finds the picked route and no other', () => {
        const html = draw({ picked: PICKED, claimable: [PICKED] });

        expect(html.match(/data-lamp="[^"]*"/g)).toEqual(['data-lamp="route"']);
        expect(drawnRoute(html, PICKED).markup).toContain('data-lamp="route"');
        expect(draw()).not.toContain('data-lamp');
    });
});
