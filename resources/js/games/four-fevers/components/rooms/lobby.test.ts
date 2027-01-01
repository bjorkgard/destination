import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vite-plus/test';
import {
    anna,
    bengt,
    bo,
    buttonsOf,
    difficulties,
    roomOf,
    seatLimits,
    textOf,
} from '../../rooms.test-helper';
import type { Room } from '../../types';
import { Lobby } from './lobby';

const live = vi.hoisted(() => ({ isLost: false }));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: () => null,
    router: {},
    usePage: () => ({ props: { locale: 'en' } }),
}));

vi.mock('@/hooks/use-updates', () => ({
    useUpdates: () => ({ ...live, isAsking: false, askNow: () => {} }),
}));

function lobby(room: Room): string {
    return renderToStaticMarkup(
        createElement(Lobby, {
            code: 'K7M2PX',
            room,
            seatLimits,
            difficulties,
            onLeave: () => {},
        }),
    );
}

const you = { isYou: true };

it('gives the host the difficulty, a bot of each level, and everyone to remove', () => {
    const html = lobby(roomOf([{ ...anna, ...you }, bo, bengt]));

    expect(buttonsOf(html)).toEqual([
        'Copy link',
        'Introductory 4',
        'Standard 5',
        'Heroic 6',
        'Remove Bo',
        'Remove Bengt',
        'Add easy bot',
        'Add normal bot',
        'Add hard bot',
        'Start game',
        'Leave room',
    ]);
    expect(textOf(html)).toContain('Bengt Easy bot');
});

it('shows anyone else the difficulty as text, and only the way out', () => {
    const html = lobby(
        roomOf([anna, { ...bo, ...you }], { difficulty: 'heroic' }),
    );

    expect(buttonsOf(html)).toEqual(['Copy link', 'Leave room']);
    expect(html).not.toContain('role="radio"');
    expect(textOf(html)).toContain(
        'Match difficulty Heroic: 6 Epidemic cards in the deck.',
    );
    expect(textOf(html)).toContain('Waiting for Anna to start the game.');
});

it('has the difficulty and the players in groups of their own, one after the other', () => {
    const html = lobby(roomOf([{ ...anna, ...you }]));
    const groups = [...html.matchAll(/<section.*?<\/section>/gs)].map(
        ([group]) => group,
    );

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatch(/<h2[^>]*>Match difficulty<\/h2>/);
    expect(groups[0]).not.toMatch(/bot/i);
    expect(groups[1]).toMatch(/<h2[^>]*>Players \(1 of 4\)<\/h2>/);
    expect(buttonsOf(groups[1])).toEqual([
        'Add easy bot',
        'Add normal bot',
        'Add hard bot',
    ]);
});

it('tells a host alone what is missing, and does not start', () => {
    const html = lobby(roomOf([{ ...anna, ...you }]));

    expect(textOf(html)).toContain(
        'Share the link or add a bot. You need at least 2 players.',
    );
    expect(html).toMatch(
        /<button[^>]*aria-disabled="true"[^>]*aria-describedby="room-status"[^>]*>(?:<[^>]*>)*Start game/,
    );
});

it('says why no bot can be added to a full room', () => {
    const html = lobby(
        roomOf([
            { ...anna, ...you },
            bo,
            bengt,
            { ...bengt, id: 4, name: 'Lars' },
        ]),
    );

    for (const label of ['Add easy bot', 'Add normal bot', 'Add hard bot']) {
        expect(html).toMatch(
            new RegExp(
                `<button[^>]*aria-disabled="true"[^>]*aria-describedby="room-full"[^>]*>(?:<[^>]*>)*${label}`,
            ),
        );
    }

    expect(html).toMatch(
        /id="room-full"[^>]*>The room is full\. Remove someone to add a bot\./,
    );
});

it('says when the connection is lost', () => {
    live.isLost = true;
    const html = textOf(lobby(roomOf([{ ...anna, ...you }])));
    live.isLost = false;

    expect(html).toContain('Connection lost. Trying again… Try now');
});
