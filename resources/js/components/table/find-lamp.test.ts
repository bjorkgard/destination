import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { findLampObject, lampPlace, placeOn } from './find-lamp';

const warn = vi.spyOn(console, 'warn');

beforeEach(() => {
    warn.mockImplementation(() => {});
});

afterEach(() => {
    warn.mockReset();
});

it('finds the object with the name of the target', () => {
    expect(findLampObject(['seat-0', 'hand', 'seat-1'], 'hand')).toBe(1);
    expect(warn).not.toHaveBeenCalled();
});

it('says once which target is missing and what was found', () => {
    expect(findLampObject(['seat-0', 'seat-1'], 'hand')).toBe(-1);
    // More objects have arrived, but the same one is missing.
    findLampObject(['seat-0', 'seat-1', 'seat-2'], 'hand');

    expect(warn.mock.calls).toEqual([
        [
            '[table.lamp-target-missing] Lamp target "hand" is not on this TableSurface (found: seat-0, seat-1). Fix: put data-lamp="hand" on the object.',
        ],
    ]);
});

it('says that nothing was found on a table without targets', () => {
    findLampObject([], 'piles');

    expect(warn.mock.lastCall?.[0]).toContain('(found: none)');
});

it('uses the first of two objects with the same name and says so once', () => {
    const names = ['seat-0', 'clock', 'clock'];

    expect(findLampObject(names, 'clock')).toBe(1);
    findLampObject(names, 'clock');

    expect(warn.mock.calls).toEqual([
        [
            '[table.lamp-target-double] Lamp target "clock" is on 2 objects of this TableSurface, and the first one is used. Fix: give each object a data-lamp of its own.',
        ],
    ]);
});

it('says nothing about two objects that the lamp does not look for', () => {
    findLampObject(['seat-0', 'pile', 'pile'], 'seat-0');

    expect(warn).not.toHaveBeenCalled();
});

const table = { x: 10, y: 20, width: 400, height: 600 };
const object = { x: 110, y: 220, width: 60, height: 40 };

it('measures an object from its centre, relative to the table', () => {
    expect(lampPlace(object, table, 'area')).toEqual({
        x: 130,
        y: 220,
        halfWidth: 30,
        halfHeight: 20,
        pool: 'area',
    });
});

it('gives a page the size of the table, with its centre on the object', () => {
    expect(lampPlace(object, table, 'page')).toEqual({
        x: 130,
        y: 220,
        halfWidth: 200,
        halfHeight: 300,
        pool: 'page',
    });
});

it('moves the place for a surface inside the table, also when it lies outside that surface', () => {
    const place = lampPlace(object, table, 'object');

    expect(placeOn(place, { x: 40, y: 300 })).toEqual({
        ...place,
        x: 90,
        y: -80,
    });
});
