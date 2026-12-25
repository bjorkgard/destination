<?php

/*
 * The drawings on the cards. resources/art/destination-goteborg/SOURCES.md says how they are made and encoded.
 */

const CARD_FILES = 'resources/js/games/destination-goteborg/cards';
const CARD_SOURCES = 'resources/art/destination-goteborg';

it('has every card in both formats and sizes, within its bytes, without EXIF or XMP', function (string $type) {
    foreach ([[240, 336, 'avif', 13_000], [240, 336, 'webp', 16_250], [480, 672, 'avif', 45_000], [480, 672, 'webp', 56_250]] as [$width, $height, $format, $most]) {
        $file = base_path(CARD_FILES."/{$type}-{$width}.{$format}");
        // How the two formats name the parts that hold them.
        preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents($file), $metadata);

        // Reads the header only, so it also works for AVIF.
        expect(array_slice(getimagesize($file), 0, 2))->toBe([$width, $height], $file);
        expect(filesize($file))->toBeLessThanOrEqual($most, $file);
        expect($metadata[0])->toBe([], $file);
    }
})->with(['1', '2', '3', '4', '5', '8', 'ferry', 'bike', 'taxi']);

it('keeps the source drawings that SOURCES.md records', function (string $type) {
    preg_match("/`cards\/{$type}\.webp`: `([\da-f]{64})`/", projectFile(CARD_SOURCES.'/SOURCES.md'), $recorded);

    expect(hash_file('sha256', base_path(CARD_SOURCES."/cards/{$type}.webp")))->toBe($recorded[1] ?? null);
})->with(['2', '3', '4', '5', '8', 'bike', 'taxi']);
