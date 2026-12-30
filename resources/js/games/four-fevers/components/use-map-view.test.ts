import { describe, expect, it } from 'vite-plus/test';
import { BOARD, MIDDLE } from '../lib/map-view';
import { coveredHeight, pictureFor, spaceAround } from './use-map-view';

const phone = { width: 375, height: 448 };
const whole = 0.3125;
const box = (left: number, top: number, width: number, height: number) => ({
    left,
    top,
    right: left + width,
    bottom: top + height,
});

describe('how much of the board the slip covers', () => {
    it('is nothing for a slip beside it or under it', () => {
        const board = box(24, 104, 962, 632);

        expect(coveredHeight(board, box(1002, 500, 414, 216))).toBe(0);
        expect(coveredHeight(board, box(24, 740, 300, 216))).toBe(0);
    });

    it('is what lies from its upper edge to the lower edge of the board', () => {
        expect(
            coveredHeight(box(0, 148, 375, 448), box(8, 372, 359, 216)),
        ).toBe(224);
    });
});

describe('the map over a slip', () => {
    it('lies in the middle of what is free, and can always be scrolled past the slip', () => {
        expect(spaceAround(phone, whole, 0)).toEqual({
            above: (448 - 900 * whole) / 2,
            below: (448 - 900 * whole) / 2,
        });
        expect(spaceAround(phone, whole, 224)).toEqual({
            above: 0,
            below: 224,
        });
        expect(spaceAround(phone, 0.75, 224)).toEqual({ above: 0, below: 224 });
    });

    it('lies under what covers its upper edge', () => {
        const board = { width: 870, height: 580 };

        expect(spaceAround(board, 1, 0, 52)).toEqual({ above: 52, below: 0 });
        expect(spaceAround(board, 0.5, 0, 52)).toEqual({
            above: 52 + 39,
            below: 39,
        });
    });
});

describe('a picked city', () => {
    const at = (scrollLeft: number, scrollTop: number) => ({
        scrollLeft,
        scrollTop,
    });

    it('leaves the picture alone when it shows', () => {
        expect(
            pictureFor(
                { x: 600, y: 300 },
                null,
                {
                    size: phone,
                    scale: whole,
                    whole,
                    covered: 224,
                    part: MIDDLE,
                },
                at(0, 0),
            ),
        ).toBeNull();
    });

    it('is hidden in a close view when it lies past an edge of what shows', () => {
        const auckland = { x: 1138, y: 838 };
        const board = { size: phone, scale: 0.75, whole, covered: 0 };
        // The middle ends at 1200, and 75 units further to the right with the whole board.
        const right = at(1138 * 0.75 - 375 + 30, 400);

        expect(
            pictureFor(auckland, null, { ...board, part: MIDDLE }, right),
        ).toBeNull();
        expect(
            pictureFor(auckland, null, { ...board, part: BOARD }, right),
        ).toMatchObject({ centre: auckland });
    });

    it('comes closer when the slip lies over it, in the middle of what is free', () => {
        const south = { x: 600, y: 860 };
        const picture = pictureFor(
            south,
            null,
            { size: phone, scale: whole, whole, covered: 224, part: MIDDLE },
            at(0, 0),
        );

        expect(picture).toMatchObject({ scale: 0.75, centre: south });
    });

    it('shows with the city that the pawn leaves where both have room', () => {
        const picture = pictureFor(
            { x: 600, y: 800 },
            { x: 500, y: 700 },
            { size: phone, scale: whole, whole, covered: 224, part: MIDDLE },
            at(0, 0),
        );

        expect(picture!.centre).toEqual({ x: 550, y: 750 });
    });

    it('shows with the other one in what the row of numbers leaves free', () => {
        const board = { width: 870, height: 580 };
        const picture = pictureFor(
            { x: 600, y: 800 },
            { x: 600, y: 300 },
            {
                size: board,
                scale: 1,
                whole: 0.644,
                covered: 0,
                coveredAbove: 52,
                part: BOARD,
            },
            at(0, 0),
        );

        expect(picture!.centre).toEqual({ x: 600, y: 550 });
        expect(500 * picture!.scale).toBeLessThanOrEqual(580 - 52 - 2 * 24);
    });

    it('is hidden when what stands in it lies under the row of numbers', () => {
        const board = {
            size: { width: 870, height: 580 },
            scale: 1,
            whole: 0.644,
            covered: 0,
            part: BOARD,
        };
        const city = { x: 300, y: 300 };

        // 40 px under the row, where a pawn can be 54 px high.
        expect(
            pictureFor(city, null, { ...board, coveredAbove: 52 }, at(0, 260)),
        ).toMatchObject({ centre: city });
        expect(
            pictureFor(city, null, { ...board, coveredAbove: 52 }, at(0, 240)),
        ).toBeNull();
    });
});
