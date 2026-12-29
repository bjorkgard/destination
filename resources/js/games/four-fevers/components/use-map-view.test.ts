import { describe, expect, it } from 'vite-plus/test';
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
                { size: phone, scale: whole, covered: 224 },
                at(0, 0),
            ),
        ).toBeNull();
    });

    it('comes closer when the slip lies over it, in the middle of what is free', () => {
        const south = { x: 600, y: 860 };
        const picture = pictureFor(
            south,
            null,
            { size: phone, scale: whole, covered: 224 },
            at(0, 0),
        );

        expect(picture).toMatchObject({ scale: 0.75, centre: south });
    });

    it('shows with the city that the pawn leaves where both have room', () => {
        const picture = pictureFor(
            { x: 600, y: 800 },
            { x: 500, y: 700 },
            { size: phone, scale: whole, covered: 224 },
            at(0, 0),
        );

        expect(picture!.centre).toEqual({ x: 550, y: 750 });
    });
});
