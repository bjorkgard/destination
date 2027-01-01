import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vite-plus/test';
import { PLACES } from './board-places';

describe('the places for the cards', () => {
    it('are the ones that board.py leaves free', () => {
        const script = readFileSync(
            new URL(
                '../../../../art/destination-goteborg/board.py',
                import.meta.url,
            ),
            'utf8',
        );
        const claims = Object.fromEntries(
            [
                ...script.matchAll(
                    /ground\.claim\('the place of the (.+?)', (.+)\)$/gm,
                ),
            ].map(([, name, boxes]) => [
                name,
                [...boxes.matchAll(/\((\d+), (\d+), (\d+), (\d+)\)/g)].map(
                    (box) => box.slice(1).map(Number),
                ),
            ]),
        );
        const boxOf = ({ x, y, width, height }: (typeof PLACES)['cards']) => [
            x,
            y,
            x + width,
            y + height,
        ];
        const [left, top, right, bottom] = boxOf(PLACES.trips);

        expect(claims).toEqual({
            'cards deck': [boxOf(PLACES.cards)],
            // The exception: the upper rows start 4 units in, beside the name Örgryte, which the script counts to there.
            'trips deck': [
                [left + 4, top, right, top + 23],
                [left, top + 23, right, bottom],
            ],
            'open cards': [boxOf(PLACES.open)],
        });
    });
});
