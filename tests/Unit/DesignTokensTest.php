<?php

/*
 * The colours of the table, read from the CSS and checked with the WCAG 2.2 formula.
 * The pairs and what they need come from section 4 of docs/design/design-language.md, the lamp from section 3.
 */

const ROOT_VIEW = 'resources/views/app.blade.php';

/** The lowest contrast of a mark on a shaded piece or an earned token. The mark is a shape and not text, so WCAG 1.4.11 counts. */
const SHADED_MARK = 3;

/** Brass takes a lighter shade than the rest. Its strength is a class here. */
const TOKEN_COMPONENT = 'resources/js/components/table/token.tsx';

/** Text or line, what it stands on, the kind of surface that is, and the lowest contrast. */
const TOKEN_PAIRS = [
    ['--ink', '--room', 'plain', 4.5],
    ['--ink', '--table', 'wood', 4.5],
    ['--ink', '--sheet', 'plain', 4.5],
    ['--ink', '--sheet-soft', 'plain', 4.5],
    ['--ink-soft', '--room', 'plain', 4.5],
    ['--ink-soft', '--sheet', 'plain', 4.5],
    // The disabled plate, and a hovered row.
    ['--ink-soft', '--sheet-soft', 'plain', 4.5],
    ['--line', '--room', 'plain', 3],
    ['--line', '--sheet', 'plain', 3],
    ['--link', '--room', 'plain', 4.5],
    ['--link', '--sheet', 'plain', 4.5],
    ['--success', '--room', 'plain', 4.5],
    ['--success', '--sheet', 'plain', 4.5],
    ['--danger-text', '--room', 'plain', 4.5],
    ['--danger-text', '--sheet', 'plain', 4.5],
    ['--on-felt', '--felt', 'felt', 4.5],
    ['--on-felt-soft', '--felt', 'felt', 4.5],
    // Also the label of a busy button, which keeps its enamel.
    ['white', '--color-enamel', 'plain', 4.5],
    ['white', '--color-enamel-red', 'plain', 4.5],
    // Carries text, so it keeps the limit of text when it is shaded like a card.
    ['--color-key', '--color-enamel-white', 'card', 4.5],
    ['--color-key', '--color-brass', 'brass', 4.5],
    ['--color-key', '--color-card-stock', 'card', 4.5],
    ['--color-key', '--color-player-0', 'piece', 4.5],
    ['--color-key', '--color-player-1', 'piece', 4.5],
    ['--color-key', '--color-player-2', 'piece', 4.5],
    ['--color-key', '--color-player-3', 'piece', 4.5],
    ['--color-key', '--color-player-4', 'piece', 4.5],
    ['--color-player-0', '--felt', 'felt', 3],
    ['--color-player-1', '--felt', 'felt', 3],
    ['--color-player-2', '--felt', 'felt', 3],
    ['--color-player-3', '--felt', 'felt', 3],
    ['--color-player-4', '--felt', 'felt', 3],
];

/** @return list<string> */
function tokenFiles(): array
{
    $root = dirname(__DIR__, 2).'/';

    return [TOKEN_FILE, ...array_map(
        fn (string $path): string => substr($path, strlen($root)),
        glob($root.'resources/js/games/*/*.css') ?: [],
    )];
}

/** The shade over an earned token, which is shade-down with the opacity that the component gives it. */
function brassShade(string $down): string
{
    if (! preg_match("/const EARNED_SHADE = 'opacity-(\d+)';/", projectFile(TOKEN_COMPONENT), $strength)) {
        throw new RuntimeException('[tokens.brass-shade] '.TOKEN_COMPONENT." has no EARNED_SHADE. Fix: keep it as const EARNED_SHADE = 'opacity-<number>'; or measure the new shade here.");
    }

    [$red, $green, $blue, $opacity] = colourOf($down);

    return sprintf('rgb(%d %d %d / %.4F)', $red, $green, $blue, $opacity * (int) $strength[1] / 100);
}

/**
 * What lies over the ground in each lamp situation. More than one stack means the weakest counts.
 * The lamp falls on wood, felt and boards only, and text is drawn above it. When it comes down it also covers a card or a piece, print and all.
 *
 * @return array<string, list<list<string>>>
 */
function lampSituations(string $surface, string $light, string $shade, string $down): array
{
    $isGround = in_array($surface, ['wood', 'felt', 'board'], true);

    return [
        'no lamp' => [[]],
        'lit centre' => [$isGround ? [$light] : []],
        'shaded edge' => [$isGround ? [$shade] : []],
        'lamp down' => match ($surface) {
            'board' => [[$shade, $down], [$down, $light]],
            'wood', 'felt' => [[$light], [$shade]],
            'card', 'piece' => [[$down]],
            'brass' => [[brassShade($down)]],
            default => [[]],
        },
    ];
}

/**
 * Every measured pair, in day and evening and in all lamp situations.
 *
 * @return array{checks: list<string>, failures: list<string>, pairs: int}
 */
function checkContrast(): array
{
    $checks = $failures = [];
    $pairs = $boards = $strips = 0;

    foreach (tokenFiles() as $file) {
        $blocks = tokenBlocks($file);
        $everywhere = array_merge(...array_values($blocks));
        $list = $file === TOKEN_FILE
            ? array_map(fn (array $pair): array => [...$pair, null], TOKEN_PAIRS)
            : [];

        // A game that brings a board sets the text, the lines and the lamp of that board on its wrapper.
        $grounds = preg_grep('/^--color-(board-(?!line$)|game-navy$)/', array_keys($everywhere)) ?: [];

        foreach (array_diff_key($blocks, ['@theme static' => true]) as $selector => $tokens) {
            if (! isset($tokens['--color-on-board'])) {
                continue;
            }

            $boards++;

            // A board with a land and a sea of its own does not lie on the global grounds.
            foreach (isset($tokens['--color-land'], $tokens['--color-sea']) ? ['--color-land', '--color-sea'] : $grounds as $ground) {
                $list[] = ['--color-on-board', $ground, 'board', 4.5, $selector];
                $list[] = ['--color-board-line', $ground, 'board', 3, $selector];
            }

            if (! isset($tokens['--color-strip'])) {
                continue;
            }

            $strips++;

            // The shade of the board covers a strip with its routes, as it covers a card with its print.
            foreach (preg_grep('/^--color-type-/', array_keys($everywhere)) ?: [] as $line) {
                $list[] = [$line, '--color-strip', 'card', 3, $selector];
            }

            // The sign and the points table are printed on plates, under the same shade. The copper letters are large.
            $list[] = ['--color-on-board', '--color-plate', 'card', 4.5, $selector];
            $list[] = ['--color-copper', '--color-plate', 'card', 3, $selector];
        }

        // A free slot has a casing in the darkest ground, above the light.
        if ($grounds !== []) {
            usort($grounds, fn (string $one, string $other): int => luminance(colourOf($everywhere[$one])) <=> luminance(colourOf($everywhere[$other])));

            foreach (preg_grep('/^--color-type-/', array_keys($everywhere)) ?: [] as $line) {
                $list[] = [$line, $grounds[0], 'plain', 3, null];
            }
        }

        $pairs += count($list);

        foreach ($list as [$text, $ground, $surface, $needed, $wrapper]) {
            $document = $wrapper === null ? 'section 4 of docs/design/design-language.md' : "section 4 of docs/design/design-language.md or the game's table-design.md";

            foreach (APPEARANCES as $appearance => $block) {
                $missing = [];
                // A token on the wrapper of a game wins, then a fixed colour, then the one of the appearance.
                $home = fn (string $token): string => match (true) {
                    $wrapper !== null && isset($blocks[$wrapper][$token]) => $wrapper,
                    $wrapper !== null && ! str_starts_with($token, '--color-') => $wrapper,
                    str_starts_with($token, '--color-') => '@theme static',
                    default => $block,
                };
                $read = function (string $token) use ($blocks, $home, $file, $document, &$missing): string {
                    $value = $token === 'white' ? '#ffffff' : $blocks[$home($token)][$token] ?? null;

                    if ($value === null) {
                        $missing[] = "[tokens.missing] {$token} is not set under {$home($token)} in {$file}. Fix: add it there with the value of {$document}.";
                    }

                    return $value ?? '#000000';
                };

                $lamp = $surface === 'wood' ? '--lamp-wood' : '--lamp-felt';
                [$textColour, $groundColour] = [colourOf($read($text)), colourOf($read($ground))];
                $down = $blocks[$wrapper ?? '']['--color-shade-down'] ?? tokenBlocks(TOKEN_FILE)['@theme static']['--color-shade-down'];
                $situations = lampSituations($surface, $read($lamp), $read("{$lamp}-shade"), $down);

                if ($missing !== []) {
                    array_push($failures, ...$missing);

                    continue;
                }

                $places = [];

                foreach (array_diff([$text, $ground], ['white']) as $token) {
                    $places[$home($token)][] = $token;
                }

                $fix = implode(', or ', array_map(
                    fn (string $place, array $tokens): string => implode(' or ', $tokens)." under {$place}",
                    array_keys($places),
                    $places,
                ));

                foreach ($situations as $situation => $stacks) {
                    $name = strtr("{$text} on {$ground}", ['--color-' => '', '--' => '']);

                    $limit = in_array($surface, ['piece', 'brass'], true) && $situation === 'lamp down' ? SHADED_MARK : $needed;
                    $measured = min(array_map(
                        fn (array $covers): float => contrast(
                            in_array($surface, ['card', 'piece', 'brass'], true) ? covered($textColour, $covers) : $textColour,
                            covered($groundColour, $covers),
                        ),
                        $stacks,
                    ));
                    $checks[] = sprintf('%s, %s, %s: %.2f', $name, $appearance, $situation, $measured);

                    if ($measured < $limit) {
                        $failures[] = sprintf(
                            '[tokens.contrast] %s: %.2f, needs %.2f. Fix: change %s in %s and update %s.',
                            "{$name}, {$appearance}, {$situation}", $measured, $limit, $fix, $file, $document,
                        );
                    }
                }
            }
        }
    }

    if ($boards === 0) {
        $failures[] = '[tokens.missing] No wrapper sets --color-on-board. Fix: add it under .game in '.TOKEN_FILE." or in the game's own CSS file.";
    }

    if ($strips === 0) {
        $failures[] = '[tokens.missing] No board sets --color-strip, so no route is measured on its strip. Fix: add it under .goteborg-board in '.TOKEN_FILE.'.';
    }

    return ['checks' => $checks, 'failures' => array_values(array_unique($failures)), 'pairs' => $pairs];
}

it('keeps every text and line readable, by day and evening, wherever the lamp stands', function () {
    ['checks' => $checks, 'failures' => $failures, 'pairs' => $pairs] = checkContrast();

    fwrite(STDERR, sprintf("\n[tokens.contrast] Read %d file(s) and %d pairs, %d measurements.\n", count(tokenFiles()), $pairs, count($checks)));

    expect($failures)->toBe([], implode("\n", $failures));
});

it('paints the room before the CSS has loaded', function (string $selector, string $block) {
    $room = tokenBlocks(TOKEN_FILE)[$block]['--room'];

    preg_match('/'.preg_quote($selector, '/').'\s*\{\s*background-color:\s*([^;]+);/', projectFile(ROOT_VIEW), $painted);

    expect($painted[1] ?? 'nothing')->toBe($room, sprintf(
        '[tokens.first-paint] %s paints %s for %s, but --room under %s in %s is %s. Fix: use the same colour in both.',
        ROOT_VIEW, $painted[1] ?? 'nothing', $selector, $block, TOKEN_FILE, $room,
    ));
})->with([
    'day' => ['html', ':root'],
    'evening' => ['html.dark', '.dark'],
]);
