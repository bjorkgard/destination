<?php

/*
 * The colours of the board of Four Fevers, read from the CSS and checked with the WCAG 2.2 formula. Section 9 of the
 * game's table-design.md says what each needs: a shape 3, text 4.5. A fever outside the choice may fall under 3 while the
 * lamp is down, so that is not measured.
 */

const FEVER_NAMES = ['ember', 'glass', 'moss', 'static'];

// So the board needs no measuring in its light and its shade.
it('gets no light and no shade from the lamp', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    expect(colourOf($colours['--lamp-felt'])[3])->toBe(0.0)
        ->and(colourOf($colours['--lamp-felt-shade'])[3])->toBe(0.0);
});

it('tells every name and line from the sea and the land', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    foreach (['--color-on-board' => 4.5, '--color-board-line' => 3, '--color-picked' => 3] as $mark => $needed) {
        foreach (['--color-sea', '--color-land'] as $ground) {
            expect(contrast(colourOf($colours[$mark]), colourOf($colours[$ground])))->toBeGreaterThanOrEqual($needed, "{$mark} on {$ground}");
        }
    }
});

it('tells the frame from the sea', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    expect(contrast(colourOf($colours['--color-frame']), colourOf($colours['--color-sea'])))->toBeGreaterThanOrEqual(3);
});

// On a disc the symbol lies on the colour, and the dark edge between the colour and the light line. Pieces have that edge too.
it('has a symbol that can be read on the disc of each fever, and an edge that tells the disc from its light line', function (string $fever) {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];
    $print = colourOf($colours['--color-print']);

    expect(contrast($print, colourOf($colours["--color-fever-{$fever}"])))->toBeGreaterThanOrEqual(4.5)
        ->and(contrast($print, colourOf($colours['--color-board-line'])))->toBeGreaterThanOrEqual(3);
})->with(FEVER_NAMES);

it('has a print that can be read on each fever', function (string $fever) {
    $blocks = tokenBlocks(TOKEN_FILE);

    expect(contrast(colourOf($blocks['@theme static']['--color-key']), colourOf($blocks['.four-fevers']["--color-fever-{$fever}"])))->toBeGreaterThanOrEqual(4.5);
})->with(FEVER_NAMES);

it('has white text that can be read on both decks', function (string $deck) {
    expect(contrast(colourOf('#ffffff'), colourOf(tokenBlocks(TOKEN_FILE)['.four-fevers']["--color-deck-{$deck}"])))->toBeGreaterThanOrEqual(4.5);
})->with(['player', 'infection']);

it('has texts and lines that can be read in the printed places, over the sea and the land', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    foreach (['--color-sea', '--color-land'] as $ground) {
        $place = covered(colourOf($colours[$ground]), [$colours['--color-place']]);

        foreach (['--color-on-board' => 4.5, '--color-board-line' => 3, '--color-print-player' => 3, '--color-print-infection' => 3] as $mark => $needed) {
            expect(contrast(colourOf($colours[$mark]), $place))->toBeGreaterThanOrEqual($needed, "{$mark} over {$ground}");
        }
    }
});

it('has numbers that can be read on the markers and on the last step', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    foreach (['outbreaks', 'rate'] as $track) {
        expect(contrast(colourOf($colours['--color-print']), colourOf($colours["--color-marker-{$track}"])))->toBeGreaterThanOrEqual(4.5);
    }

    expect(contrast(colourOf($colours['--color-on-board']), colourOf($colours['--color-loss'])))->toBeGreaterThanOrEqual(4.5);
});

it('has a symbol that can be seen on the back of both decks', function (string $deck) {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    expect(contrast(colourOf($colours['--color-board-line']), colourOf($colours["--color-back-{$deck}"])))->toBeGreaterThanOrEqual(3);
})->with(['player', 'infection']);
