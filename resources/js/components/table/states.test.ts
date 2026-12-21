import { describe, expect, it } from 'vite-plus/test';
import { buttonState, cardLook, noteLines } from './states';

describe('cardLook', () => {
    const resting = {
        isRaised: false,
        isMarked: false,
        hasPlayableLine: false,
        isShaded: false,
        takesPress: false,
    };

    it('leaves a card that is only shown on the table', () => {
        expect(cardLook({})).toEqual(resting);
        expect(cardLook({ isHeld: true })).toEqual(resting);
    });

    it('gives a playable card its line, and lifts it under the pointer or with focus', () => {
        const look = {
            ...resting,
            hasPlayableLine: true,
            takesPress: true,
        };

        expect(cardLook({ isPlayable: true })).toEqual(look);
        expect(cardLook({ isPlayable: true, isHeld: true })).toEqual({
            ...look,
            isRaised: true,
        });
    });

    it('leaves a card that cannot be picked on the table', () => {
        expect(cardLook({ isPlayable: false, isHeld: true })).toEqual(resting);
    });

    it('lets selected win over playable and shaded', () => {
        expect(
            cardLook({ isSelected: true, isPlayable: true, isShaded: true }),
        ).toEqual({
            ...resting,
            isRaised: true,
            isMarked: true,
            takesPress: true,
        });
    });

    it('keeps a selected card raised while it waits', () => {
        expect(cardLook({ isSelected: true, isPlayable: false })).toEqual({
            ...resting,
            isRaised: true,
            isMarked: true,
        });
    });

    it('shades a playable card and keeps its line under the shade', () => {
        expect(cardLook({ isPlayable: true, isShaded: true })).toEqual({
            ...resting,
            hasPlayableLine: true,
            isShaded: true,
            takesPress: true,
        });
    });
});

describe('buttonState', () => {
    it('lets busy win over disabled, so that the label stays readable while it waits', () => {
        expect(buttonState({})).toBe('resting');
        expect(buttonState({ isDisabled: true })).toBe('disabled');
        expect(buttonState({ isBusy: true })).toBe('busy');
        expect(buttonState({ isBusy: true, isDisabled: true })).toBe('busy');
    });
});

describe('noteLines', () => {
    it('breaks a note where its longest line is shortest', () => {
        expect(noteLines('Hela turen')).toEqual(['Hela', 'turen']);
        expect(noteLines('Bara 1:a kortet')).toEqual(['Bara 1:a', 'kortet']);
        expect(noteLines('1st card only')).toEqual(['1st card', 'only']);
    });

    it('keeps one word on one line', () => {
        expect(noteLines('Taxi')).toEqual(['Taxi']);
    });
});
