<?php

/*
 * The colours of the board of Four Fevers, read from the CSS and checked with the WCAG 2.2 formula. Section 9 of the
 * game's table-design.md says what each needs: a shape 3, text 4.5. A fever outside the choice may fall under 3 while the
 * lamp is down, so that is not measured.
 */

const FEVER_NAMES = ['ember', 'glass', 'moss', 'static'];

/** @return list<string> The board and the four kinds of land. */
function fourFeversGrounds(): array
{
    return ['--color-felt', ...array_map(fn (string $fever): string => "--color-land-{$fever}", FEVER_NAMES)];
}

it('tells every fever, name and line from the board and the land, wherever the lamp stands', function () {
    $colours = tokenBlocks(TOKEN_FILE)['.four-fevers'];
    $needs = ['--color-on-board' => 4.5, '--color-board-line' => 3, '--color-picked' => 3, ...array_fill_keys(array_map(fn (string $fever): string => "--color-fever-{$fever}", FEVER_NAMES), 3)];

    foreach ($needs as $mark => $needed) {
        foreach (fourFeversGrounds() as $ground) {
            foreach ([[], [$colours['--lamp-felt']], [$colours['--lamp-felt-shade']]] as $covers) {
                expect(contrast(colourOf($colours[$mark]), covered(colourOf($colours[$ground]), $covers)))
                    ->toBeGreaterThanOrEqual($needed, "{$mark} on {$ground}");
            }
        }
    }
});

it('has a print that can be read on each fever', function (string $fever) {
    $blocks = tokenBlocks(TOKEN_FILE);

    expect(contrast(colourOf($blocks['@theme static']['--color-key']), colourOf($blocks['.four-fevers']["--color-fever-{$fever}"])))->toBeGreaterThanOrEqual(4.5);
})->with(FEVER_NAMES);

it('has white text that can be read on both decks', function (string $deck) {
    expect(contrast(colourOf('#ffffff'), colourOf(tokenBlocks(TOKEN_FILE)['.four-fevers']["--color-deck-{$deck}"])))->toBeGreaterThanOrEqual(4.5);
})->with(['player', 'infection']);
