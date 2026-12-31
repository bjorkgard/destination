<?php

use App\Enums\GameStage;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Games\DestinationGoteborg\PlaysGames;
use Tests\Feature\Games\FourFevers\PlaysMatches;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\TestCase;

/*
|--------------------------------------------------------------------------
| Test Case
|--------------------------------------------------------------------------
|
| The closure you provide to your test functions is always bound to a specific PHPUnit test
| case class. By default, that class is "PHPUnit\Framework\TestCase". Of course, you may
| need to change it using the "pest()" function to bind different classes or traits.
|
*/

pest()->extend(TestCase::class)
    ->use(RefreshDatabase::class)
    ->in('Feature');

pest()->use(PlaysGames::class)->in('Feature/Games/DestinationGoteborg', 'Feature/Games/CleanGamesTest.php', 'Feature/Games/AttachGuestGamesTest.php', 'Feature/Games/MatchChatTest.php');

pest()->use(PlaysMatches::class)->in('Feature/Games/FourFevers');

/*
|--------------------------------------------------------------------------
| Expectations
|--------------------------------------------------------------------------
|
| When you're writing tests, you often need to check that values meet certain conditions. The
| "expect()" function gives you access to a set of "expectations" methods that you can use
| to assert different things. Of course, you may extend the Expectation API at any time.
|
*/

expect()->extend('toBeOne', function () {
    return $this->toBe(1);
});

/*
|--------------------------------------------------------------------------
| Functions
|--------------------------------------------------------------------------
|
| While Pest is very powerful out-of-the-box, you may have some testing code specific to your
| project that you don't want to repeat in every file. Here you can also expose helpers as
| global functions to help you to reduce the number of lines of code in your test files.
|
*/

function something()
{
    // ..
}

/**
 * Register a beta game with the avatar `configurable-game/token` beside Destination Göteborg.
 */
function registerBetaAvatar(): void
{
    app()->instance(ConfigurableGame::class, new ConfigurableGame(stage: GameStage::Beta, avatars: ['configurable-game/token' => 'Token']));
    config(['games.manifests' => [DestinationGoteborg::class, ConfigurableGame::class]]);
}

/*
 * The colours of app.css and how they mix, for the tests that measure contrast.
 */

const TOKEN_FILE = 'resources/css/app.css';

/** Which block of the CSS holds the tokens of an appearance. */
const APPEARANCES = ['day' => ':root', 'evening' => '.dark'];

function projectFile(string $path): string
{
    return (string) file_get_contents(dirname(__DIR__).'/'.$path);
}

/**
 * The custom properties of a CSS file by selector. What only applies in a media query is left out.
 * The lamp colour is written once, so its number is put in here.
 *
 * @return array<string, array<string, string>>
 */
function tokenBlocks(string $file): array
{
    $css = preg_replace(['#/\*.*?\*/#s', '/@media[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/'], '', projectFile($file));
    preg_match('/--lamp-light:\s*([^;]+);/', projectFile(TOKEN_FILE), $light);
    $css = str_replace('var(--lamp-light)', $light[1] ?? 'var(--lamp-light)', (string) $css);
    preg_match_all('/([^{};]+)\{([^{}]*)\}/', $css, $rules, PREG_SET_ORDER);
    $blocks = [];

    foreach ($rules as [, $selector, $body]) {
        preg_match_all('/(--[\w-]+)\s*:\s*([^;]+);/', $body, $tokens);
        $blocks[trim($selector)] = [...$blocks[trim($selector)] ?? [], ...array_combine($tokens[1], $tokens[2])];
    }

    return $blocks;
}

/** @return array{float, float, float, float} Red, green and blue from 0 to 255, and the opacity. */
function colourOf(string $value): array
{
    if (preg_match('/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i', $value, $hex)) {
        return [hexdec($hex[1]), hexdec($hex[2]), hexdec($hex[3]), 1.0];
    }

    if (preg_match('#^rgb\((\d+) (\d+) (\d+) / ([\d.]+)\)$#', $value, $rgb)) {
        return [(float) $rgb[1], (float) $rgb[2], (float) $rgb[3], (float) $rgb[4]];
    }

    throw new InvalidArgumentException("[tokens.format] {$value} is not a colour this test can read. Fix: write it as #rrggbb or rgb(r g b / a).");
}

/**
 * @param  array{float, float, float, float}  $colour
 * @param  list<string>  $covers  From the bottom.
 * @return array{float, float, float, float}
 */
function covered(array $colour, array $covers): array
{
    foreach ($covers as $cover) {
        [$red, $green, $blue, $opacity] = colourOf($cover);
        $colour = [
            $red * $opacity + $colour[0] * (1 - $opacity),
            $green * $opacity + $colour[1] * (1 - $opacity),
            $blue * $opacity + $colour[2] * (1 - $opacity),
            1.0,
        ];
    }

    return $colour;
}

/** @param array{float, float, float, float} $colour */
function luminance(array $colour): float
{
    [$red, $green, $blue] = array_map(
        fn (float $channel): float => $channel / 255 <= 0.04045 ? $channel / 255 / 12.92 : (($channel / 255 + 0.055) / 1.055) ** 2.4,
        array_slice($colour, 0, 3),
    );

    return 0.2126 * $red + 0.7152 * $green + 0.0722 * $blue;
}

/**
 * @param  array{float, float, float, float}  $one
 * @param  array{float, float, float, float}  $other
 */
function contrast(array $one, array $other): float
{
    $luminances = [luminance($one), luminance($other)];

    return (max($luminances) + 0.05) / (min($luminances) + 0.05);
}
