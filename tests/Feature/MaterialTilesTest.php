<?php

/*
 * The wood, felt and paper tiles. Section 2 of docs/design/design-language.md says how they are laid.
 * Not every PHP decodes AVIF, so the pixels are read from the WebP files. resources/art/materials/make.py measures both.
 */

/** The material, its blend, the colour under it, its lamp, and what is drawn on it with the contrast that each needs. The lamp never falls on a sheet. */
dataset('materials', [
    'wood' => ['wood', 'soft-light', '--table', '--lamp-wood', ['--ink' => 4.5]],
    'felt' => ['felt', 'soft-light', '--felt', '--lamp-felt', ['--on-felt' => 4.5, '--on-felt-soft' => 4.5]],
    'paper' => ['paper', 'hard-light', '--sheet', null, [
        '--ink' => 4.5, '--ink-soft' => 4.5, '--link' => 4.5, '--success' => 4.5, '--danger-text' => 4.5, '--line' => 3,
    ]],
]);

/** One channel from 0 to 1, with the formulas of W3C Compositing and Blending Level 1. */
function blended(string $blend, float $ground, float $tile): float
{
    return match (true) {
        $blend === 'hard-light' && $tile <= 0.5 => $ground * 2 * $tile,
        $blend === 'hard-light' => $ground + (2 * $tile - 1) * (1 - $ground),
        $tile <= 0.5 => $ground - (1 - 2 * $tile) * $ground * (1 - $ground),
        default => $ground + (2 * $tile - 1) * (($ground <= 0.25 ? ((16 * $ground - 12) * $ground + 4) * $ground : sqrt($ground)) - $ground),
    };
}

/** @return list<int> Every colour in the WebP tile, once, as 0xAARRGGBB. Alpha 0 is opaque. */
function tileColours(string $material): array
{
    $image = imagecreatefromwebp(public_path("materials/{$material}.webp"));
    $colours = [];

    for ($y = 0; $y < imagesy($image); $y++) {
        for ($x = 0; $x < imagesx($image); $x++) {
            $colours[imagecolorat($image, $x, $y)] = true;
        }
    }

    return array_keys($colours);
}

it('has the six material tiles and nothing else', function () {
    expect(array_map('basename', glob(public_path('materials/*'))))->toBe([
        'felt.avif', 'felt.webp', 'paper.avif', 'paper.webp', 'wood.avif', 'wood.webp',
    ]);
});

it('keeps a tile at its size and within its bytes, without EXIF or XMP', function (string $material, string $format) {
    $file = public_path("materials/{$material}.{$format}");
    // How the two formats name the parts that hold them.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents($file), $metadata);

    // Reads the header only, so it also works for AVIF.
    expect(array_slice(getimagesize($file), 0, 2))->toBe([1024, 1024]);
    expect(filesize($file))->toBeLessThanOrEqual(33_000);
    expect($metadata[0])->toBe([]);
})->with(['wood', 'felt', 'paper'])->with(['avif', 'webp']);

it('has only opaque greys in a tile', function (string $material) {
    // WebP rounds a few greys one level off in one channel.
    $wrong = array_filter(tileColours($material), function (int $colour): bool {
        $channels = [$colour >> 16 & 255, $colour >> 8 & 255, $colour & 255];

        return $colour >> 24 !== 0 || max($channels) - min($channels) > 1;
    });

    expect(array_map(dechex(...), $wrong))->toBe([]);
})->with(['wood', 'felt', 'paper']);

it('keeps text on a tile readable on its worst pixel', function (string $material, string $blend, string $ground, ?string $lamp, array $texts, string $appearance) {
    $tokens = tokenBlocks(TOKEN_FILE)[APPEARANCES[$appearance]];
    $flat = array_slice(colourOf($tokens[$ground]), 0, 3);
    $tiled = array_map(fn (int $colour): array => [
        ...array_map(
            fn (float $channel, int $shift): float => 255 * blended($blend, $channel / 255, ($colour >> $shift & 255) / 255),
            $flat,
            [16, 8, 0],
        ),
        1.0,
    ], tileColours($material));
    $lights = ['no lamp' => []];

    if ($lamp !== null) {
        $lights += ['lit centre' => [$tokens[$lamp]], 'shaded edge' => [$tokens["{$lamp}-shade"]]];
    }

    $failures = [];

    foreach ($lights as $light => $covers) {
        $under = array_map(fn (array $colour): array => covered($colour, $covers), $tiled);

        foreach ($texts as $text => $needed) {
            $measured = min(array_map(fn (array $colour): float => contrast(colourOf($tokens[$text]), $colour), $under));

            if ($measured < $needed) {
                $failures[] = sprintf('%s on %s, %s, %s: %.2f, needs %.2f', $text, $material, $appearance, $light, $measured, $needed);
            }
        }
    }

    expect($failures)->toBe([]);
})->with('materials')->with(['day', 'evening']);

it('has no seam where a tile meets itself', function (string $material) {
    $image = imagecreatefromwebp(public_path("materials/{$material}.webp"));
    // The mean difference in grey between two columns, or between two rows.
    $columns = fn (int $one, int $other): float => array_sum(array_map(
        fn (int $y): int => abs((imagecolorat($image, $one, $y) & 255) - (imagecolorat($image, $other, $y) & 255)), range(0, 1023),
    )) / 1024;
    $rows = fn (int $one, int $other): float => array_sum(array_map(
        fn (int $x): int => abs((imagecolorat($image, $x, $one) & 255) - (imagecolorat($image, $x, $other) & 255)), range(0, 1023),
    )) / 1024;

    foreach ([$columns, $rows] as $difference) {
        // Lines half a tile apart have nothing in common, like the edges of a scan that is cut and not joined.
        $unrelated = array_sum(array_map(fn (int $line): float => $difference($line, $line + 512), range(0, 511))) / 512;

        // The encoder does not know that the edges meet, so it leaves a jump there of 0.45 to 0.78 of that.
        expect($difference(0, 1023) / $unrelated)->toBeLessThan(0.8);
    }
})->with(['wood', 'felt', 'paper']);
