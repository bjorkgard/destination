<?php

/*
 * The table of the game on the start page. tests/Feature/LandingArtTest.php checks what every game's table must have.
 */

/** @return array<string, array<string, array<string, mixed>>> The pieces of the moving layer, by size and name. */
function landingPieces(): array
{
    $layer = json_decode(file_get_contents(resource_path('games/destination-goteborg/landing/layer.json')), true);

    return array_map(fn (array $size): array => $size['pieces'], $layer['sizes']);
}

it('has the nine pieces of the moving layer in the order in which they are laid', function () {
    $pieces = ['table', 'ferry-card-shadow', 'ferry-card', 'tram-card-shadow', 'tram-card', 'tram-1', 'tram-2', 'tram-3', 'tram-4'];

    expect(array_map(array_keys(...), landingPieces()))
        ->toBe(['wide-1280' => $pieces, 'wide-2560' => $pieces, 'tall-720' => $pieces, 'tall-1080' => $pieces]);
});

it('rolls the third tram away from the second', function (string $size) {
    ['tram-2' => $second, 'tram-3' => $third] = landingPieces()[$size];
    $gap = fn (int $way): float => hypot(
        $third['left'] + $way * $third['roll'][0] - $second['left'] - $second['roll'][0],
        $third['top'] + $way * $third['roll'][1] - $second['top'] - $second['roll'][1],
    );

    // Rolled the other way, the two run into each other.
    expect($gap(1))->toBeGreaterThan($gap(-1));
})->with(['wide-1280', 'wide-2560', 'tall-720', 'tall-1080']);
