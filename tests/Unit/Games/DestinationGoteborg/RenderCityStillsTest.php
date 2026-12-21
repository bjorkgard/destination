<?php

use App\Games\DestinationGoteborg\Console\RenderCityStills;

it('fails rather than writes a still GD could not encode', function (Closure $write) {
    $encode = fn () => $this->encode($write);

    expect(fn () => $encode->call(new RenderCityStills))->toThrow(RuntimeException::class, 'GD could not encode the still.');
})->with([
    'false' => fn () => fn () => false,
    'nothing written' => fn () => fn () => true,
]);

it('returns the bytes GD wrote', function () {
    $encode = fn () => $this->encode(function () {
        echo 'AVIF';

        return true;
    });

    expect($encode->call(new RenderCityStills))->toBe('AVIF');
});

it('makes each AVIF smaller than its WebP, both within the budget', function () {
    $image = imagecreatetruecolor(320, 180);

    for ($y = 0; $y < 180; $y += 4) {
        for ($x = 0; $x < 320; $x += 4) {
            imagefilledrectangle($image, $x, $y, $x + 3, $y + 3, ($x * 7919 + $y * 104729) % 0xFFFFFF);
        }
    }

    $encode = fn () => $this->encodeBoth($image, 60_000);
    ['avif' => $avif, 'webp' => $webp] = $encode->call(new RenderCityStills);

    expect(strlen($avif))->toBeLessThan(strlen($webp))
        ->and(strlen($webp))->toBeLessThanOrEqual(60_000)
        ->and(substr($avif, 4, 8))->toBe('ftypavif')
        ->and(substr($webp, 8, 4))->toBe('WEBP');
});

it('paints a dark column through the whole image from its neighbours, and leaves a short dark line alone', function () {
    $image = imagecreatetruecolor(40, 30);
    imagefilledrectangle($image, 0, 0, 39, 29, 0x3C3C3C);
    // The edge of the tiles: two dark columns from top to bottom. A road: a dark line through a third of the height.
    imagefilledrectangle($image, 20, 0, 21, 29, 0x101010);
    imagefilledrectangle($image, 8, 0, 8, 9, 0x101010);

    $mend = fn () => $this->mendSeams($image);
    $mend->call(new RenderCityStills);

    expect(imagecolorat($image, 20, 15))->toBe(0x3C3C3C)
        ->and(imagecolorat($image, 21, 29))->toBe(0x3C3C3C)
        ->and(imagecolorat($image, 8, 5))->toBe(0x101010);
});
