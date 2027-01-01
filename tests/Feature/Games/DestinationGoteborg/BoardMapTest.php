<?php

/*
 * The drawn map under the routes. resources/art/destination-goteborg/board.py makes and measures it.
 * Not every PHP decodes AVIF, so the pixels are read from the WebP files. The script measures both.
 */

const BOARD_FILES = 'resources/js/games/destination-goteborg';
const BOARD_SHAPES = 'resources/js/components/game/board-shapes.tsx';
const BOARD_VIEW = BOARD_FILES.'/lib/board-view.ts';

/** @return array{stations: list<array{id: string, name: string, x: int, y: int}>, routes: list<array<string, mixed>>} */
function boardMap(): array
{
    return json_decode(projectFile('resources/maps/goteborg.json'), true, flags: JSON_THROW_ON_ERROR);
}

/** A colour or the shade of the board, which .goteborg-board in the CSS sets for the match only. */
function boardToken(string $name): string
{
    return tokenBlocks(TOKEN_FILE)['.goteborg-board'][$name];
}

/**
 * The luminance of the darkest pixel in a box of board units, of those that count.
 *
 * @param  list<string>  $covers  What lies over the picture.
 * @param  callable(float, float): bool  $counts  Gets the middle of a pixel in board units.
 */
function darkestIn(GdImage $image, array $covers, float $left, float $top, float $right, float $bottom, callable $counts): float
{
    // What each level of a channel adds to the luminance. Every colour of the picture in a list would take too much memory.
    static $tables = [];
    [$red, $green, $blue] = $tables[implode($covers)] ??= array_map(
        fn (int $channel): array => array_map(function (int $level) use ($channel, $covers): float {
            $colour = [0, 0, 0, 1.0];
            $colour[$channel] = round(covered([$level, $level, $level, 1.0], $covers)[$channel]);

            return luminance($colour);
        }, range(0, 255)),
        [0, 1, 2],
    );
    // The map and the strip of land on its right.
    $scale = imagesx($image) / 1275;
    $darkest = 1.0;
    $counted = 0;

    for ($y = max(0, (int) ($top * $scale)); $y < min(imagesy($image), $bottom * $scale); $y++) {
        for ($x = max(0, (int) ($left * $scale)); $x < min(imagesx($image), $right * $scale); $x++) {
            if ($counts(($x + 0.5) / $scale, ($y + 0.5) / $scale)) {
                $colour = imagecolorat($image, $x, $y);
                $darkest = min($darkest, $red[$colour >> 16 & 255] + $green[$colour >> 8 & 255] + $blue[$colour & 255]);
                $counted++;
            }
        }
    }

    return $counted > 0 ? $darkest : throw new RuntimeException('No pixel was measured.');
}

/**
 * How well a dark colour shows on the darkest pixel, under the same shade. Under 1 when that pixel is darker still.
 *
 * @param  list<string>  $covers
 */
function contrastOver(string $colour, array $covers, float $ground): float
{
    return ($ground + 0.05) / (luminance(covered(colourOf($colour), $covers)) + 0.05);
}

/** The board as it is, and while a player chooses. */
dataset('lights', [
    'as it is' => [fn (): array => []],
    'shaded' => [fn (): array => [boardToken('--color-shade-down')]],
]);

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
 * The names of the areas as AreaLabels draws them: lines, their middle, baseline of the first line, space between lines,
 * size of the letters and space after each in em.
 *
 * @return list<array{list<string>, int, int, int, int, float}>
 */
function areaNames(): array
{
    // Up to the end of the component, so a value that is gone is not taken from the next one.
    [$drop, $lift, $step] = writtenOnBoard(
        '/function AreaLabels\((?:(?!\n}).)*?y=\{y \+ (\d+) - (\d+) \* \(lines\.length - 1\)\}(?:(?!\n}).)*?dy=\{index === 0 \? 0 : (\d+)\}/s',
    );
    preg_match_all("/^    \[\[('.+')\], (\d+), (\d+), '(\w+)'\],$/m", projectFile(BOARD_SHAPES), $areas, PREG_SET_ORDER);

    return array_map(function (array $area) use ($drop, $lift, $step): array {
        preg_match_all("/'([^']+)'/", $area[1], $lines);
        [$size, $spacing] = writtenOnBoard("/^    {$area[4]}: \{ fontSize: (\d+), letterSpacing: '([\d.]+)em'/m");
        $baseline = (int) $area[3] + (int) $drop - (int) $lift * (count($lines[1]) - 1);

        return [$lines[1], (int) $area[2], $baseline, (int) $step, (int) $size, (float) $spacing];
    }, $areas);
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
    'small AVIF' => ['board-1275.avif', 1275, 800, 150_000],
    'small WebP' => ['board-1275.webp', 1275, 800, 187_500],
    'large AVIF' => ['board-2550.avif', 2550, 1600, 350_000],
    'large WebP' => ['board-2550.webp', 2550, 1600, 437_500],
]);

it('is drawn from the stations and shores that the game has now', function (string $path) {
    $name = basename($path);
    preg_match("/`{$name}` `([\da-f]{64})`/", projectFile('resources/art/destination-goteborg/SOURCES.md'), $drawnFrom);

    expect(hash('sha256', projectFile($path)))
        ->toBe($drawnFrom[1] ?? null, "{$name} has changed since the map was drawn. Run resources/art/destination-goteborg/board.py again.");
})->with(['resources/maps/goteborg.json', 'resources/js/lib/land.ts']);

it('lets the strip of every route stand out from every pixel beside it', function (string $file, array $covers) {
    $image = imagecreatefromwebp(base_path(BOARD_FILES."/{$file}"));
    ['stations' => $stations, 'routes' => $routes] = boardMap();
    $stations = array_column($stations, null, 'id');
    [$parallelShift] = writtenOnBoard('/export const PARALLEL_SHIFT = (\d+);/', BOARD_VIEW);
    [$stationGap] = writtenOnBoard('/export const STATION_GAP = (\d+);/', 'resources/js/lib/game.ts');
    [$strip] = writtenOnBoard('/\{\.\.\.bed\}\s+strokeWidth=\{4\}\s+className="fill-\((--[\w-]+)\) stroke-\(\1\)"/');
    $failures = [];

    expect($routes)->toHaveCount(86);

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
        $shift = $side * (int) $parallelShift;
        $x1 = $from['x'] - $dy * $shift / $length;
        $y1 = $from['y'] + $dx * $shift / $length;
        $end = (int) $stationGap / $length;
        // From the edge of the strip, which is 7.5 units from its line in the detail view.
        $ground = darkestIn(
            $image,
            $covers,
            min($x1, $x1 + $dx) - 16, min($y1, $y1 + $dy) - 16, max($x1, $x1 + $dx) + 16, max($y1, $y1 + $dy) + 16,
            function (float $x, float $y) use ($x1, $y1, $dx, $dy, $length, $end): bool {
                $along = max($end, min(1 - $end, (($x - $x1) * $dx + ($y - $y1) * $dy) / $length ** 2));
                $away = hypot($x - $x1 - $along * $dx, $y - $y1 - $along * $dy);

                return $away >= 7.5 && $away <= 16;
            },
        );
        $measured = contrastOver(boardToken($strip), $covers, $ground);

        if ($measured < 3) {
            $failures[] = sprintf('%s, %d to the side: %.2f, needs 3', $route['id'], $shift, $measured);
        }
    }

    expect($failures)->toBe([]);
})->with(['board-1275.webp', 'board-2550.webp'])->with('lights');

it('keeps the names readable on their pale edge', function (string $pattern, string $file, array $covers) {
    [$ink, $edge] = writtenOnBoard($pattern, $file);

    expect(contrastOver(
        boardToken("--color-{$ink}"),
        $covers,
        luminance(covered(colourOf(boardToken($edge)), $covers)),
    ))->toBeGreaterThanOrEqual(4.5);
})->with([
    'stations' => ['/<StationName\s[^>]*className="fill-([\w-]+) stroke-\((--[\w-]+)\)"/', BOARD_FILES.'/components/game/board.tsx'],
    'areas' => ['/function AreaLabels\((?:(?!\n}).)*?className="fill-([\w-]+) stroke-\((--[\w-]+)\)"/s', BOARD_SHAPES],
])->with('lights');

it('keeps the names of the areas readable on every pixel under them', function (string $file, array $covers) {
    $image = imagecreatefromwebp(base_path(BOARD_FILES."/{$file}"));
    $areas = areaNames();
    $failures = [];

    expect($areas)->toHaveCount(7);

    foreach ($areas as [$lines, $x, $baseline, $step, $size, $spacing]) {
        foreach ($lines as $index => $line) {
            $half = $size * (widthOfName($line) + $spacing * mb_strlen($line)) / 2;
            $y = $baseline + $step * $index;
            $height = preg_match('/[ÅÄÖ]/u', $line) ? 15 : 12;
            $measured = contrastOver(
                boardToken('--color-on-board'),
                $covers,
                darkestIn($image, $covers, $x - $half, $y - $height, $x + $half, $y + 4, fn (): bool => true),
            );

            if ($measured < 4.5) {
                $failures[] = sprintf('%s: %.2f, needs 4.5', $line, $measured);
            }
        }
    }

    expect($failures)->toBe([]);
})->with(['board-1275.webp', 'board-2550.webp'])->with('lights');
