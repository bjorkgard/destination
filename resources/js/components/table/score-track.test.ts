import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vite-plus/test';
import { ScoreTrack } from './score-track';
import type { ScoreTrackProps } from './score-track';

const anna = { seat: 0, name: 'Anna', score: 1 };

const bo = { seat: 1, name: 'Bo', score: 31 };

/** The track, which only the eye gets, and the texts of the list beside it. */
function parts(props: ScoreTrackProps): { track: string; texts: string[] } {
    const html = renderToStaticMarkup(createElement(ScoreTrack, props));
    const [track, list] = html.split('<ul');

    return {
        track,
        texts: list
            .split('<li')
            .slice(1)
            .map((item) => `<${item}`.replaceAll(/<[^>]*>/g, ' ').trim()),
    };
}

it('writes every score as text and hides the track from a screen reader', () => {
    const { track, texts } = parts({
        material: 'felt',
        highest: 40,
        players: [anna, bo],
    });

    expect(track).toMatch(/^<div[^>]*><div aria-hidden="true"/);
    expect(texts.map((text) => text.replaceAll(/\s+/g, ' '))).toEqual([
        'Anna 1 point',
        'Bo 31 points',
    ]);
});

it('writes the whole score when it is above the highest', () => {
    const { track, texts } = parts({
        material: 'felt',
        highest: 20,
        players: [bo],
    });

    expect(texts[0]).toContain('31 points');
    expect(track.match(/data-space/g)).toHaveLength(21);
    expect(track.slice(track.lastIndexOf('data-space'))).toContain(
        'data-seat="1"',
    );
});

it.each([
    { highest: 5, score: 2.5, spaces: 6 },
    { highest: 5.5, score: 5.5, spaces: 6 },
    { highest: -3, score: 2.5, spaces: 1 },
])(
    'shows the marker and the score as given: $score of $highest',
    ({ highest, score, spaces }) => {
        const { track, texts } = parts({
            material: 'felt',
            highest,
            players: [{ ...anna, score }],
        });

        expect(track.match(/data-space/g)).toHaveLength(spaces);
        expect(track.match(/data-seat/g)).toHaveLength(1);
        expect(texts[0]).toContain(`${score} points`);
    },
);

it('shows every marker on a shared space', () => {
    const { track } = parts({
        material: 'sheet',
        highest: 5,
        players: [anna, { ...bo, score: 1 }],
    });

    expect(track.match(/data-seat/g)).toHaveLength(2);
});

it('does not compile in combinations that cannot be', () => {
    const track = { material: 'felt', highest: 5, players: [anna] } as const;
    const whole: ScoreTrackProps = track;
    // @ts-expect-error It takes its lines and text from what it lies on, so it must know.
    const nowhere: ScoreTrackProps = { highest: 5, players: [anna] };
    // @ts-expect-error Its small text may not stand on wood.
    const onWood: ScoreTrackProps = { ...track, material: 'wood' };
    // @ts-expect-error Every score is written beside a name.
    const nobody: ScoreTrackProps = { ...track, players: [{ seat: 0 }] };
    // @ts-expect-error The spaces come from the highest score.
    const filled: ScoreTrackProps = { ...track, children: '1' };

    expect([whole, nowhere, onWood, nobody, filled]).toHaveLength(5);
});
