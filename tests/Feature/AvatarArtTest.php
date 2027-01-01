<?php

use App\Avatars\Avatars;
use App\Enums\GameStage;
use App\Games\GameRegistry;
use Dom\XMLDocument;
use Tests\Fixtures\Games\ConfigurableGame;

/**
 * Every file in the avatar folders of the platform and of the games, also those of a game that is not registered.
 *
 * @return array<string, string> The path by avatar key. A file that is no SVG keeps its ending in the key.
 */
function avatarFiles(): array
{
    $files = [];

    foreach (glob(resource_path('js/components/players/avatars/*')) as $file) {
        $files['general/'.basename($file, '.svg')] = $file;
    }

    foreach (glob(resource_path('js/games/*/avatars/*')) as $file) {
        $files[basename(dirname($file, 2)).'/'.basename($file, '.svg')] = $file;
    }

    return $files;
}

/**
 * The avatars without a file, and the files without an avatar that everyone may see.
 *
 * @return array{missing: list<string>, extra: list<string>}
 */
function avatarArtFaults(): array
{
    $public = Avatars::GENERAL;

    foreach (app(GameRegistry::class)->manifests() as $manifest) {
        if ($manifest->stage() === GameStage::Released) {
            $public += $manifest->avatars();
        }
    }

    return [
        'missing' => array_keys(array_diff_key($public, avatarFiles())),
        'extra' => array_keys(array_diff_key(avatarFiles(), $public)),
    ];
}

it('has one file for each general avatar and each avatar of a public game, and no other, because built files are public', function () {
    expect(avatarArtFaults())->toBe(['missing' => [], 'extra' => []]);
});

it('counts every avatar file of a game that is not released as one too many', function (GameStage $stage) {
    config(['games.manifests' => [ConfigurableGame::class]]);
    app()->instance(ConfigurableGame::class, new ConfigurableGame(
        slug: 'destination-goteborg',
        stage: $stage,
        avatars: ['destination-goteborg/herring-gull' => 'Herring gull', 'destination-goteborg/crane' => 'Eriksbergskranen'],
    ));

    expect(avatarArtFaults())->toBe([
        'missing' => [],
        'extra' => ['destination-goteborg/crane', 'destination-goteborg/herring-gull'],
    ]);
})->with(['beta' => GameStage::Beta, 'closed beta' => GameStage::ClosedBeta]);

it('keeps each file a small, plain drawing on the shared grid, over a disc that covers the letter', function () {
    $shapes = ['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon'];

    // Those that wait in release/ until their game is released are not in avatarFiles(), since they are not public.
    foreach ([...array_values(avatarFiles()), ...glob(resource_path('games/*/release/avatars/*'))] as $file) {
        // Throws on malformed XML, which a browser does not draw either.
        $svg = XMLDocument::createFromFile($file)->documentElement;
        $disc = $svg->firstElementChild;
        $elements = [];
        $attributes = [];
        $colours = [];

        foreach ([$svg, ...$svg->querySelectorAll('*')] as $element) {
            $elements[] = $element->tagName;
            array_push($attributes, ...$element->getAttributeNames());
            array_push($colours, $element->getAttribute('fill'), $element->getAttribute('stroke'));
        }

        $colours = array_unique(array_map(strtolower(...), array_diff(array_filter($colours, is_string(...)), ['none'])));

        expect($svg->getAttribute('viewBox'))->toBe('0 0 64 64', $file)
            ->and($disc?->tagName)->toBe('circle', $file)
            ->and(array_map($disc->getAttribute(...), ['cx', 'cy', 'r', 'fill']))->toBe(['32', '32', '32', '#fcfcfa'], $file)
            ->and(array_values(array_diff($elements, $shapes)))->toBe([], $file)
            ->and(preg_grep('/^(style|on.*|(.*:)?href)$/i', $attributes))->toBe([], $file)
            ->and(filesize($file))->toBeLessThanOrEqual(4096, $file)
            ->and(preg_grep('/^#[0-9a-f]{6}$/', $colours, PREG_GREP_INVERT))->toBe([], $file)
            ->and(count($colours))->toBeLessThanOrEqual(6, $file);
    }
});
