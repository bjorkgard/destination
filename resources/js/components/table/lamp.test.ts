import { expect, it } from 'vite-plus/test';
import { aimLamp, clearedLamp, lampOn, lightPool, shadePool } from './lamp';
import type { Lamp } from './lamp';

/** What each layer stands on, whether it is to be seen, and what waits. */
function summary({ layers, next }: Lamp<string>) {
    return {
        layers: layers.map(({ target, isShown }) => [target, isShown]),
        next: next?.target ?? null,
    };
}

/** The lamp on its way from the hand to seat 1. */
const moving = aimLamp(lampOn('hand'), 'seat-1', 'light', [1, 0]);

it('fades the old place into the new one', () => {
    expect(summary(moving)).toEqual({
        layers: [
            ['hand', false],
            ['seat-1', true],
        ],
        next: null,
    });
    expect(moving.time).toBe('light');
});

it('goes back to the first layer for the next place', () => {
    expect(summary(aimLamp(moving, 'page', 'light', [0, 1])).layers).toEqual([
        ['page', true],
        ['seat-1', false],
    ]);
});

it('keeps the old place at full and clears the new one when a movement is interrupted early', () => {
    const lamp = aimLamp(moving, 'page', 'light', [0.8, 0.2]);

    expect(summary(lamp)).toEqual({
        layers: [
            ['hand', true],
            ['seat-1', false],
        ],
        next: 'page',
    });
    expect(lamp.time).toBe('clear');
});

it('keeps the new place at full and clears the old one when a movement is interrupted late', () => {
    expect(summary(aimLamp(moving, 'page', 'light', [0.3, 0.7]))).toEqual({
        layers: [
            ['hand', false],
            ['seat-1', true],
        ],
        next: 'page',
    });
});

it('gives the cleared layer the new place, at the pace it was asked for', () => {
    const lamp = clearedLamp(aimLamp(moving, 'route', 'down', [0.8, 0.2]));

    expect(summary(lamp)).toEqual({
        layers: [
            ['hand', false],
            ['route', true],
        ],
        next: null,
    });
    expect(lamp.time).toBe('down');
});

it('fades an interrupted movement from what is really seen', () => {
    const from = (lamp: Lamp<string>) => lamp.layers.map((layer) => layer.from);
    const interrupted = aimLamp(moving, 'page', 'light', [0.3, 0.7]);

    expect(from(interrupted)).toEqual([0.3, 0.7]);
    expect(from(clearedLamp(interrupted))).toEqual([0, 1]);
});

it('lets a layer that clears go on when the target changes again', () => {
    const first = aimLamp(moving, 'page', 'light', [0.8, 0.2]);

    expect(aimLamp(first, 'seat-2', 'light', [0.9, 0.1]).layers).toBe(
        first.layers,
    );
});

it('ends at the last of several changes while a layer clears', () => {
    const first = aimLamp(moving, 'page', 'light', [0.8, 0.2]);
    const second = aimLamp(first, 'seat-2', 'light', [0.9, 0.1]);
    const last = aimLamp(second, 'seat-3', 'light', [0.95, 0.05]);

    expect(summary(clearedLamp(last)).layers).toEqual([
        ['hand', false],
        ['seat-3', true],
    ]);
});

it('ends at the last of several changes before anything has been drawn', () => {
    const lamp = aimLamp(moving, 'seat-2', 'light', [1, 0]);

    expect(summary(lamp)).toEqual({
        layers: [
            ['hand', false],
            ['seat-2', true],
        ],
        next: null,
    });
});

it('goes back without a stop when the old place is asked for again', () => {
    const lamp = aimLamp(moving, 'hand', 'light', [0.8, 0.2]);

    expect(summary(lamp)).toEqual({
        layers: [
            ['hand', true],
            ['seat-1', false],
        ],
        next: null,
    });
    expect(lamp.time).toBe('light');
});

it('stays when the kept place is asked for while the other clears', () => {
    const clearing = aimLamp(moving, 'page', 'light', [0.8, 0.2]);
    const lamp = aimLamp(clearing, 'hand', 'light', [0.9, 0.1]);

    expect(summary(clearedLamp(lamp))).toEqual({
        layers: [
            ['hand', true],
            ['seat-1', false],
        ],
        next: null,
    });
});

it('changes nothing when the lamp is already on its way there', () => {
    expect(aimLamp(moving, 'seat-1', 'light', [0.8, 0.2])).toBe(moving);
});

it('is on at once when it was off, and off at once', () => {
    const off = lampOn<string>(null);
    const on = aimLamp(off, 'hand', 'light', [1, 0]);

    expect(on).toEqual(lampOn('hand'));
    expect(aimLamp(on, null, 'light', [1, 0])).toEqual(off);
});

it('forgets what waits when it goes off during a movement', () => {
    const clearing = aimLamp(moving, 'page', 'light', [0.8, 0.2]);

    expect(clearedLamp(aimLamp(clearing, null, 'light', [0.9, 0.1]))).toEqual(
        lampOn(null),
    );
});

const seat = { x: 100, y: 50, halfWidth: 30, halfHeight: 20 };

it('sizes the pool of an object from its edges', () => {
    const place = { ...seat, pool: 'object' } as const;

    expect(lightPool(place, 'white')).toBe(
        'radial-gradient(78px 68px at 100px 50px, white, transparent)',
    );
    // The shade starts at the nearer edge of the object: 30 of 150 px.
    expect(shadePool(place, 'black')).toBe(
        'radial-gradient(150px 140px at 100px 50px, transparent 20%, black)',
    );
});

it('gives an area a wider pool than an object', () => {
    const place = { ...seat, pool: 'area' } as const;

    expect(lightPool(place, 'white')).toContain('110px 100px at');
    expect(shadePool(place, 'black')).toContain('230px 220px at');
});

it('lets the pool of a page reach 46% of the table and its edges', () => {
    const table = { x: 200, y: 300, halfWidth: 200, halfHeight: 300 };
    const place = { ...table, pool: 'page' } as const;

    expect(lightPool(place, 'white')).toContain('184px 276px at 200px 300px');
    expect(shadePool(place, 'black')).toContain('200px 300px at 200px 300px');
});

it('keeps the centre of the pool when it lies outside the surface', () => {
    const place = { ...seat, y: -40, pool: 'object' } as const;

    expect(shadePool(place, 'black')).toContain('at 100px -40px');
});
