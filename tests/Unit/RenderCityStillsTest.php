<?php

use App\Console\Commands\RenderCityStills;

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
