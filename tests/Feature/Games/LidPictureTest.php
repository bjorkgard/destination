<?php

use App\Games\GameRegistry;
use Tests\Fixtures\Games\ConfigurableGame;

/**
 * The lid files of every registered beta game.
 *
 * @return list<string>
 */
function betaLidFiles(): array
{
    $files = [];

    foreach (app(GameRegistry::class)->manifests() as $manifest) {
        if ($manifest->isBeta()) {
            array_push($files, ...glob(resource_path("js/games/{$manifest->slug()}/lid-*")));
        }
    }

    return $files;
}

it('has all four lid files of a game that has any, and Destination Göteborg has them', function () {
    $lids = [];
    foreach (glob(resource_path('js/games/*/lid-*')) as $file) {
        $lids[basename(dirname($file))][] = basename($file);
    }

    expect($lids)->toHaveKey('destination-goteborg')
        ->each->toBe(['lid-448.avif', 'lid-448.webp', 'lid-896.avif', 'lid-896.webp']);
});

it('keeps each lid file at its size, within its bytes and without EXIF or XMP', function (int $width, string $format, int $limit) {
    $files = glob(resource_path("js/games/*/lid-{$width}.{$format}"));

    expect($files)->not->toBeEmpty();
    foreach ($files as $file) {
        // How the two formats name the parts that hold them.
        preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents($file), $found);

        // Reads the header only, so it also works for AVIF, which PHP cannot decode here.
        expect(array_slice(getimagesize($file), 0, 2))->toBe([$width, $width], $file)
            ->and(filesize($file))->toBeLessThanOrEqual($limit, $file)
            ->and($found[0])->toBe([], $file);
    }
})->with([
    'AVIF 448' => [448, 'avif', 30_000],
    'AVIF 896' => [896, 'avif', 100_000],
    'WebP 448' => [448, 'webp', 37_500],
    'WebP 896' => [896, 'webp', 125_000],
]);

it('has no lid file of a beta game, because built files are public', function () {
    expect(betaLidFiles())->toBe([]);
});

it('finds the lid files of a game that is beta', function () {
    config(['games.manifests' => [ConfigurableGame::class]]);
    app()->instance(ConfigurableGame::class, new ConfigurableGame(slug: 'destination-goteborg', isBeta: true));

    expect(betaLidFiles())->toHaveCount(4);
});
