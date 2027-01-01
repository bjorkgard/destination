import type { City, Table } from '../types';
import type { Numbers } from './chain';
import { DISC, NAME_LINE, edgeNamePlaces, numberBox } from './city-picture';
import type { CityPicture } from './city-picture';
import { ABOVE_LETTERS, namePlace, nameWidth, showsNames } from './map-view';
import type { BoardPart, Box, Point } from './map-view';
import { cityName } from './names';
import { distance } from './trips';

/** How high a number of an outbreak is, and how much wider for each more in the same city, in pixels. */
export const BADGE_SIZE = 18;
const WIDER = 12;

/** How wide the badge of a city with so many numbers is, in pixels. */
export const badgeWidth = (numbers: number) =>
    BADGE_SIZE + (numbers - 1) * WIDER;

/** How much of a thing lies inside its outline on each side, as a share of it. Its corners are mostly empty. */
const INSIDE = 0.28;

/** How far a badge stays from what it must not cover, in pixels, so that the two never meet at an edge. */
const CLEAR = 0.05;

/**
 * What a badge costs for what it covers, where one pixel further from the upper left costs 1. First come the names and the
 * numbers of pieces, then another city and another badge, then that it lies nearer to the middle of another city or only
 * touches the edge of its own, and last the own pawns and station.
 */
const COSTS = {
    text: 1e6,
    otherText: 1e4,
    other: 1e3,
    astray: 500,
    loose: 100,
    own: 0.5,
};

/** Something that a badge keeps clear of. */
type Cover = { box: Box; cost: number };

/**
 * Where the badge of each city that broke out lies, in pixels on the board: on what stands in the city, as near its upper
 * left as it can be without covering a name that shows, a number of pieces, another city or another badge. Where all of that
 * is not possible, it covers as little as it can. It is wide enough for all numbers of the city. `named` are the cities
 * whose names show.
 */
export function badgePlaces(
    numbers: Numbers,
    map: Table['map'],
    pictures: Map<string, CityPicture>,
    named: City[],
    scale: number,
    part: BoardPart,
): Map<string, Box> {
    const texts = [
        ...named.map((city) => nameBox(city, pictures.get(city.id)!, scale)),
        ...(showsNames(scale) ? edgeNameBoxes(map, scale, part) : []),
    ].map((box): Cover => ({ box, cost: COSTS.text }));
    const cities = map.cities.map((city) => ({
        id: city.id,
        ...partsOf(city, pictures.get(city.id)!, scale),
    }));
    const places = new Map<string, Box>();

    for (const [cityId, { length }] of numbers) {
        const own = cities.find(({ id }) => id === cityId)!;
        const covers = [
            ...texts,
            ...cities.flatMap(({ id, disc, objects, counts }) => [
                ...counts.map((box) => ({
                    box,
                    cost: id === cityId ? COSTS.text : COSTS.otherText,
                })),
                ...(id === cityId
                    ? objects
                          .filter(({ isFever }) => !isFever)
                          .map(({ box }) => ({ box, cost: COSTS.own }))
                    : [disc, ...objects.map(({ box }) => box)].map((box) => ({
                          box,
                          cost: COSTS.other,
                      }))),
            ]),
            ...[...places.values()].map((box) => ({ box, cost: COSTS.other })),
        ];
        places.set(
            cityId,
            bestPlace(
                [own.disc, ...own.objects.map(({ box }) => box)],
                cities
                    .filter(({ id }) => id !== cityId)
                    .map(({ disc }) => disc),
                covers,
                badgeWidth(length),
                scale,
                part,
            ),
        );
    }

    return places;
}

/** What a city shows, in pixels on the board: its disc, what stands on it, and the numbers of pieces. */
function partsOf({ x, y }: Point, { objects }: CityPicture, scale: number) {
    const at = (box: Box) => moved(box, { x: x * scale, y: y * scale });
    const reach = Math.max(DISC * scale, 6);

    return {
        disc: at({ left: -reach, right: reach, top: -reach, bottom: reach }),
        objects: objects.map(({ kind, body }) => ({
            box: at(body),
            isFever: kind !== 'pawn' && kind !== 'station',
        })),
        counts: objects.flatMap(({ number }) =>
            number ? [at(numberBox(number))] : [],
        ),
    };
}

/**
 * The cheapest place that touches one of these things, of which the disc is the first, and of two places the one nearest to
 * their upper left. One that is free has an edge in line with that of something, or can be moved until it has, so that no
 * others are tried but some on the way to the disc.
 */
function bestPlace(
    things: Box[],
    otherDiscs: Box[],
    covers: Cover[],
    width: number,
    scale: number,
    { left, width: across, height }: BoardPart,
): Box {
    const half = BADGE_SIZE / 2;
    const corner = {
        x: Math.min(...things.map((thing) => thing.left)),
        y: Math.min(...things.map((thing) => thing.top)),
    };
    /** Around the middle of the first number. A wider badge has more to its left, so the first stays when it grows. */
    const badgeAt = ({ x, y }: Point): Box => ({
        left: x + half - width,
        right: x + half,
        top: y - half,
        bottom: y + half,
    });
    const reach = {
        left: corner.x - width,
        right: Math.max(...things.map((thing) => thing.right)) + width,
        top: corner.y - 2 * half,
        bottom: Math.max(...things.map((thing) => thing.bottom)) + 2 * half,
    };
    const near = covers
        .filter(({ box }) => sharedArea(box, reach) > 0)
        .map((cover) => ({ ...cover, grown: grown(cover.box) }));
    const insides = things.map(insideOf);
    const touched = [...things, ...insides];
    const middle = middleOf(things[0]);
    const rivals = otherDiscs.map(middleOf);
    const inwards = (from: number, to: number) =>
        [0, 0.2, 0.4, 0.6, 0.8].map((share) => from + share * (to - from));
    const columns = [
        ...inwards(corner.x, middle.x),
        left * scale + width - half,
        (left + across) * scale - half,
        ...near.flatMap(({ box }) => [
            box.left - half - CLEAR,
            box.right + width - half + CLEAR,
        ]),
        ...touched.flatMap((box) => [
            box.left - half + CLEAR,
            box.right + half - CLEAR,
        ]),
    ];
    const rows = [
        ...inwards(corner.y, middle.y),
        half,
        height * scale - half,
        ...near.flatMap(({ box }) => [
            box.top - half - CLEAR,
            box.bottom + half + CLEAR,
        ]),
        ...touched.flatMap((box) => [
            box.top - half + CLEAR,
            box.bottom + half - CLEAR,
        ]),
    ];
    let best = { place: badgeAt(corner), cost: Infinity };

    for (const x of columns) {
        for (const y of rows) {
            const place = badgeAt({ x, y });
            const first = { ...place, left: x - half };
            const touches = (thing: Box) => sharedArea(first, thing) > 0;

            if (
                place.left < left * scale ||
                place.right > (left + across) * scale ||
                place.top < 0 ||
                place.bottom > height * scale ||
                !things.some(touches)
            ) {
                continue;
            }

            // A cost only grows, so a place is left as soon as it is no cheaper than the best.
            let cost = distance({ x, y }, corner);

            if (cost >= best.cost) {
                continue;
            }

            const away = distance({ x, y }, middle);
            cost +=
                (rivals.some((rival) => distance({ x, y }, rival) <= away)
                    ? COSTS.astray
                    : 0) + (insides.some(touches) ? 0 : COSTS.loose);

            for (let i = 0; i < near.length && cost < best.cost; i++) {
                const area = sharedArea(place, near[i].grown);

                // The first bit costs too, so that it is never just a little.
                if (area > 0) {
                    cost += near[i].cost * (1 + area);
                }
            }

            if (cost < best.cost) {
                best = { place, cost };
            }
        }
    }

    return best.place;
}

const middleOf = ({ left, right, top, bottom }: Box): Point => ({
    x: (left + right) / 2,
    y: (top + bottom) / 2,
});

/** A box with half of the distance that a badge keeps from it, so that one in line with it by chance is too near. */
const grown = ({ left, right, top, bottom }: Box): Box => ({
    left: left - CLEAR / 2,
    right: right + CLEAR / 2,
    top: top - CLEAR / 2,
    bottom: bottom + CLEAR / 2,
});

/** A box without its outermost parts. */
function insideOf({ left, right, top, bottom }: Box): Box {
    const [across, down] = [INSIDE * (right - left), INSIDE * (bottom - top)];

    return {
        left: left + across,
        right: right - across,
        top: top + down,
        bottom: bottom - down,
    };
}

function sharedArea(one: Box, other: Box): number {
    return (
        Math.max(
            0,
            Math.min(one.right, other.right) - Math.max(one.left, other.left),
        ) *
        Math.max(
            0,
            Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top),
        )
    );
}

const moved = ({ left, right, top, bottom }: Box, { x, y }: Point): Box => ({
    left: left + x,
    right: right + x,
    top: top + y,
    bottom: bottom + y,
});

/** At least all of the name, where CityName draws it. */
function nameBox(city: City, { box }: CityPicture, scale: number): Box {
    const width = nameWidth(cityName(city));
    const { left, top } = namePlace(city.label, box, {
        width,
        height: NAME_LINE,
    });

    return moved(
        {
            left,
            right: left + width,
            top: top + ABOVE_LETTERS,
            bottom: top + NAME_LINE,
        },
        { x: city.x * scale, y: city.y * scale },
    );
}

/** At least all of the names where the links leave the map, each with its arrow. */
function edgeNameBoxes(
    map: Table['map'],
    scale: number,
    part: BoardPart,
): Box[] {
    return edgeNamePlaces(map, scale, part).map(
        ({ cityId, side, x, middle }) => {
            const city = map.cities.find(({ id }) => id === cityId)!;
            const width = nameWidth(`‹ ${cityName(city)}`);

            return {
                left: side === 'left' ? x : x - width,
                right: side === 'left' ? x + width : x,
                top: middle - NAME_LINE / 2 + ABOVE_LETTERS,
                bottom: middle + NAME_LINE / 2,
            };
        },
    );
}
