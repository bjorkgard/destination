<?php

/*
 * The drawn map under the routes. resources/art/destination-goteborg/board.py makes and measures it.
 * Not every PHP decodes AVIF, so the pixels are read from the WebP files. The script measures both.
 */

const BOARD_FILES = 'resources/js/games/destination-goteborg';
const BOARD_SHAPES = 'resources/js/components/game/board-shapes.tsx';
const BOARD_GEOMETRY = 'resources/js/lib/game.ts';
const BOARD_VIEW = BOARD_FILES.'/lib/board-view.ts';

/** @return array{stations: list<array{id: string, name: string, x: int, y: int}>, routes: list<array<string, mixed>>} */
function boardMap(): array
{
    return json_decode(projectFile('resources/maps/goteborg.json'), true, flags: JSON_THROW_ON_ERROR);
}

/**
 * The luminance of the lightest pixel in a box of board units, of those that count.
 *
 * @param  callable(float, float): bool  $counts  Gets the middle of a pixel in board units.
 */
function lightestIn(GdImage $image, float $left, float $top, float $right, float $bottom, callable $counts): float
{
    // What each level of a channel adds to the luminance. Every colour of the picture in a list would take too much memory.
    static $red = array_map(fn (int $level): float => luminance([$level, 0, 0, 1.0]), range(0, 255));
    static $green = array_map(fn (int $level): float => luminance([0, $level, 0, 1.0]), range(0, 255));
    static $blue = array_map(fn (int $level): float => luminance([0, 0, $level, 1.0]), range(0, 255));
    $scale = imagesx($image) / 1200;
    $lightest = 0.0;

    for ($y = max(0, (int) ($top * $scale)); $y < min(imagesy($image), $bottom * $scale); $y++) {
        for ($x = max(0, (int) ($left * $scale)); $x < min(imagesx($image), $right * $scale); $x++) {
            if ($counts(($x + 0.5) / $scale, ($y + 0.5) / $scale)) {
                $colour = imagecolorat($image, $x, $y);
                $lightest = max($lightest, $red[$colour >> 16 & 255] + $green[$colour >> 8 & 255] + $blue[$colour & 255]);
            }
        }
    }

    return $lightest;
}

/** What is lighter than the ground must be this much lighter. A ground that is lighter than it gives less than 1. */
function contrastOver(string $colour, float $ground): float
{
    return (luminance(colourOf($colour)) + 0.05) / ($ground + 0.05);
}

/**
 * What the board writes at this place in its source. It fails when the place is gone, so nothing is measured with old values.
 *
 * @return list<string>
 */
function writtenOnBoard(string $pattern, string $file = BOARD_SHAPES): array
{
    if (preg_match($pattern, projectFile($file), $match) !== 1) {
        throw new RuntimeException("{$file} no longer holds {$pattern}. Read it here in its new form.");
    }

    return array_slice($match, 1);
}

/**
 * How many units further to one side the board moves some routes, by route ID. As routeLine adds them.
 *
 * @return array<string, int>
 */
function movedRoutes(): array
{
    [$entries] = writtenOnBoard('/export const ROUTE_SHIFTS: Record<string, number> = \{\n(.*?)\n\};/s', BOARD_GEOMETRY);
    $lines = explode("\n", $entries);
    $moved = [];

    foreach ($lines as $line) {
        if (preg_match("/^    '([a-z-]+)': (-?\d+),$/", $line, $entry) !== 1) {
            throw new RuntimeException(BOARD_GEOMETRY." has a moved route that this test cannot read: {$line}");
        }

        $moved[$entry[1]] = (int) $entry[2];
    }

    return $moved;
}

/**
 * The names written on the board: lines, what part of them stands at x, x, baseline of the first line, space between
 * lines, size of the letters and space after each in em. As StationName and AreaLabels draw them.
 *
 * @return array<string, list<array{list<string>, string, int, int, int, int, float}>>
 */
function boardNames(): array
{
    $source = projectFile(BOARD_SHAPES);
    $stations = array_column(boardMap()['stations'], null, 'id');
    preg_match_all("/^    '?([a-z-]+)'?: \['(start|middle|end)', (-?\d+), (-?\d+)\],$/m", $source, $places, PREG_SET_ORDER);
    [$broken] = writtenOnBoard('/TWO_LINE_NAMES = \[(.*?)\]/s');
    // Up to the end of the component, so a value that is gone is not taken from the next one.
    [$stationSize] = writtenOnBoard('/function StationName\((?:(?!\n}).)*?fontSize=\{(\d+)\}/s');
    [$stationStep] = writtenOnBoard('/function StationName\((?:(?!\n}).)*?dy=\{index === 0 \? 0 : (\d+)\}/s');
    [$drop, $lift, $areaStep] = writtenOnBoard(
        '/function AreaLabels\((?:(?!\n}).)*?y=\{y \+ (\d+) - (\d+) \* \(lines\.length - 1\)\}(?:(?!\n}).)*?dy=\{index === 0 \? 0 : (\d+)\}/s',
    );
    preg_match_all("/^    \[\[('.+')\], (\d+), (\d+), '(\w+)'\],$/m", $source, $areas, PREG_SET_ORDER);

    return [
        'stations' => array_map(function (array $place) use ($stations, $broken, $stationSize, $stationStep): array {
            [, $id, $anchor, $x, $y] = $place;
            $name = $stations[$id]['name'];
            $lines = str_contains($broken, "'{$id}'") ? preg_split('/ (?=\S+$)/', $name) : [$name];

            return [$lines, $anchor, $stations[$id]['x'] + (int) $x, $stations[$id]['y'] + (int) $y, (int) $stationStep, (int) $stationSize, 0.0];
        }, $places),
        'areas' => array_map(function (array $area) use ($drop, $lift, $areaStep): array {
            preg_match_all("/'([^']+)'/", $area[1], $lines);
            [$size, $spacing] = writtenOnBoard("/^    {$area[4]}: \{ fontSize: (\d+), letterSpacing: '([\d.]+)em'/m");
            $baseline = (int) $area[3] + (int) $drop - (int) $lift * (count($lines[1]) - 1);

            return [$lines[1], 'middle', (int) $area[2], $baseline, (int) $areaStep, (int) $size, (float) $spacing];
        }, $areas),
    ];
}

/** How wide a line is in em. The widths were measured in Instrument Sans 500 and 600 and rounded up, so it is never less than drawn. */
function widthOfName(string $line): float
{
    $widths = [' ' => 0.21, 'Iijl' => 0.27, 'frt' => 0.41, 'Js' => 0.49, 'aekvxyäåé' => 0.57, 'bdghnopuö' => 0.62, 'BEFLPRST' => 0.68, 'AHKNUVYÄÅ' => 0.74, 'M' => 0.9, 'm' => 0.93, 'W' => 1.1];
    $total = 0.0;

    foreach (mb_str_split($line) as $letter) {
        // The other capitals.
        $total += array_find($widths, fn (float $width, string $letters): bool => str_contains($letters, $letter)) ?? 0.8;
    }

    return $total;
}

it('has the four files of the map in their size and within their bytes, without EXIF or XMP', function (string $name, int $width, int $height, int $most) {
    $file = base_path(BOARD_FILES."/{$name}");
    // How the two formats name the parts that hold them.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents($file), $metadata);

    // Reads the header only, so it also works for AVIF.
    expect(array_slice(getimagesize($file), 0, 2))->toBe([$width, $height]);
    expect(filesize($file))->toBeLessThanOrEqual($most);
    expect($metadata[0])->toBe([]);
})->with([
    'small AVIF' => ['board-1200.avif', 1200, 800, 150_000],
    'small WebP' => ['board-1200.webp', 1200, 800, 187_500],
    'large AVIF' => ['board-2400.avif', 2400, 1600, 350_000],
    'large WebP' => ['board-2400.webp', 2400, 1600, 437_500],
]);

it('is drawn from the stations and shores that the game has now', function (string $path) {
    $name = basename($path);
    preg_match("/`{$name}` `([\da-f]{64})`/", projectFile('resources/art/destination-goteborg/SOURCES.md'), $drawnFrom);

    expect(hash('sha256', projectFile($path)))
        ->toBe($drawnFrom[1] ?? null, "{$name} has changed since the map was drawn. Run resources/art/destination-goteborg/board.py again.");
})->with(['resources/maps/goteborg.json', 'resources/js/lib/land.ts']);

it('lets every route stand out from the lightest pixel along it', function (string $file) {
    $image = imagecreatefromwebp(base_path(BOARD_FILES."/{$file}"));
    $colours = tokenBlocks(TOKEN_FILE)['@theme static'];
    ['stations' => $stations, 'routes' => $routes] = boardMap();
    $stations = array_column($stations, null, 'id');
    [$parallelShift] = writtenOnBoard('/export const PARALLEL_SHIFT = (\d+);/', BOARD_VIEW);
    $moved = movedRoutes();
    $failures = [];

    expect($routes)->toHaveCount(86);
    expect(array_diff(array_keys($moved), array_column($routes, 'id')))->toBe([]);

    foreach ($routes as $route) {
        [$from, $to] = [$stations[$route['from']], $stations[$route['to']]];
        [$dx, $dy] = [$to['x'] - $from['x'], $to['y'] - $from['y']];
        $length = hypot($dx, $dy);
        $side = match (true) {
            $route['parallel'] === null => 0,
            str_ends_with($route['id'], '-a') => -1,
            default => 1,
        };

        // The board draws every route in the same place in the detail view and in the overview.
        $shift = $side * (int) $parallelShift + ($moved[$route['id']] ?? 0);
        $x1 = $from['x'] - $dy * $shift / $length;
        $y1 = $from['y'] + $dx * $shift / $length;
        $ground = lightestIn(
            $image,
            min($x1, $x1 + $dx) - 16, min($y1, $y1 + $dy) - 16, max($x1, $x1 + $dx) + 16, max($y1, $y1 + $dy) + 16,
            function (float $x, float $y) use ($x1, $y1, $dx, $dy, $length): bool {
                $along = max(0, min(1, (($x - $x1) * $dx + ($y - $y1) * $dy) / $length ** 2));

                return hypot($x - $x1 - $along * $dx, $y - $y1 - $along * $dy) <= 16;
            },
        );
        $measured = contrastOver($colours['--color-type-'.($route['type'] ?? 'any')], $ground);

        if ($measured < 3) {
            $failures[] = sprintf('%s, %d to the side: %.2f, needs 3', $route['id'], $shift, $measured);
        }
    }

    expect($failures)->toBe([]);
})->with(['board-1200.webp', 'board-2400.webp']);

it('keeps the names readable on the lightest pixel under them', function (string $file, string $kind, string $token, int $count) {
    $image = imagecreatefromwebp(base_path(BOARD_FILES."/{$file}"));
    $colour = tokenBlocks(TOKEN_FILE)['@theme static'][$token];
    $names = boardNames()[$kind];
    $failures = [];

    expect($names)->toHaveCount($count);

    foreach ($names as [$lines, $anchor, $x, $baseline, $step, $size, $spacing]) {
        foreach ($lines as $index => $line) {
            $width = $size * (widthOfName($line) + $spacing * mb_strlen($line));
            $left = $x - $width * ['start' => 0, 'middle' => 0.5, 'end' => 1][$anchor];
            $y = $baseline + $step * $index;
            $height = preg_match('/[ÅÄÖ]/u', $line) ? 15 : 12;
            $measured = contrastOver($colour, lightestIn($image, $left, $y - $height, $left + $width, $y + 4, fn (): bool => true));

            if ($measured < 4.5) {
                $failures[] = sprintf('%s: %.2f, needs 4.5', $line, $measured);
            }
        }
    }

    expect($failures)->toBe([]);
})->with(['board-1200.webp', 'board-2400.webp'])->with([
    'stations' => ['stations', '--color-player-0', 34],
    'areas' => ['areas', '--color-game-on-navy-muted', 7],
]);
