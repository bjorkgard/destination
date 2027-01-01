<?php

use App\Models\User;

/*
 * The printed board under the routes. resources/art/four-fevers/map.py makes and measures it. Not every PHP decodes AVIF,
 * so the pixels are read from the WebP files. The script makes the same checks on all four.
 */

const WORLD_FILES = 'resources/games/four-fevers';

/** @return array{cities: list<array<string, mixed>>, links: list<array<string, mixed>>} */
function drawnWorld(): array
{
    return json_decode(projectFile(WORLD_FILES.'/map.json'), true, flags: JSON_THROW_ON_ERROR);
}

/** @return array<string, list<list<array{float, float}>>> The closed lines of each region in land.json. */
function drawnLand(): array
{
    return array_map(function (string $path): array {
        return array_map(function (string $line): array {
            preg_match_all('/(-?[\d.]+) (-?[\d.]+)/', $line, $points, PREG_SET_ORDER);

            return array_map(fn (array $point): array => [(float) $point[1], (float) $point[2]], $points);
        }, explode('Z', rtrim($path, 'Z')));
    }, json_decode(projectFile(WORLD_FILES.'/land.json'), true, flags: JSON_THROW_ON_ERROR));
}

/**
 * Whether the point is in the shapes, where a shape in another one is a hole.
 *
 * @param  list<list<array{float, float}>>  $shapes
 */
function isOnLand(float $x, float $y, array $shapes): bool
{
    $isInside = false;

    foreach ($shapes as $shape) {
        [$x1, $y1] = $shape[count($shape) - 1];

        foreach ($shape as [$x2, $y2]) {
            if (($y1 > $y) !== ($y2 > $y) && $x < ($x2 - $x1) * ($y - $y1) / ($y2 - $y1) + $x1) {
                $isInside = ! $isInside;
            }

            [$x1, $y1] = [$x2, $y2];
        }
    }

    return $isInside;
}

/**
 * Points along the lines of a link, about a unit apart, as linkPaths in map-view.ts draws them: two lines for a link
 * that goes over the edge.
 *
 * @param  array<string, mixed>  $link
 * @return list<list<array{float, float}>>
 */
function pointsOfLink(array $link): array
{
    $cities = array_column(drawnWorld()['cities'], null, 'id');
    [$from, $to] = array_map(fn (string $id): array => [$cities[$id]['x'], $cities[$id]['y']], [$link['from'], $link['to']]);
    $lines = isset($link['edges']) ? [[$from, null, $link['edges'][0]], [$to, null, $link['edges'][1]]] : [[$from, $link['curve'] ?? null, $to]];

    return array_map(function (array $line): array {
        [[$x0, $y0], $bend, [$x2, $y2]] = $line;
        // A straight line is a curve with its control point in the middle.
        [$x1, $y1] = $bend ?? [($x0 + $x2) / 2, ($y0 + $y2) / 2];
        $steps = (int) ceil(hypot($x1 - $x0, $y1 - $y0) + hypot($x2 - $x1, $y2 - $y1));

        return array_map(function (int $step) use ($steps, $x0, $y0, $x1, $y1, $x2, $y2): array {
            $t = $step / $steps;

            return [
                (1 - $t) ** 2 * $x0 + 2 * $t * (1 - $t) * $x1 + $t ** 2 * $x2,
                (1 - $t) ** 2 * $y0 + 2 * $t * (1 - $t) * $y1 + $t ** 2 * $y2,
            ];
        }, range(0, $steps));
    }, $lines);
}

/** A number from the code of the page, or of the script. It fails when it is gone, so nothing is measured with an old one. */
function numberOnMap(string $file, string $pattern, string $folder = 'resources/js/games/four-fevers'): float
{
    if (preg_match($pattern, projectFile("{$folder}/{$file}"), $match) !== 1) {
        throw new RuntimeException("{$file} no longer holds {$pattern}. Read it here in its new form.");
    }

    return (float) $match[1];
}

/**
 * The whole board, or the MIDDLE of it that a small window shows.
 *
 * @return list<int> Left, width and height, in the units of map.json.
 */
function partOnMap(string $name): array
{
    return array_map(fn (string $side): int => (int) numberOnMap('lib/map-view.ts', "/{$name}: BoardPart = [^}]*{$side}: (-?\\d+)/"), ['left', 'width', 'height']);
}

/** How wide letters are, in em. They were measured in Familjen Grotesk 600 and rounded up. LETTERS in lib/map-view.ts has the same. */
const LETTER_WIDTHS = [' ' => 0.2, 'ijl' => 0.26, 'tf' => 0.33, '‹›r' => 0.39, 'sz' => 0.48, 'yLxvc' => 0.52, 'ekoóö' => 0.55, 'ughnabdpqT' => 0.58, 'SPBRAVKC' => 0.63, 'DGH' => 0.68, 'N' => 0.71, 'w' => 0.8, 'm' => 0.85];

const WIDEST_LETTER = 0.9;

/** How wide a name is in em, and never less than drawn. */
function widthOnMap(string $name): float
{
    return array_sum(array_map(
        fn (string $letter): float => array_find(LETTER_WIDTHS, fn (float $width, string $letters): bool => str_contains($letters, $letter)) ?? WIDEST_LETTER,
        mb_str_split($name),
    ));
}

/** The box round what stands in a city, in board units from its middle. */
function boxOnMap(string $name): array
{
    return array_map(fn (int $index): float => numberOnMap('lib/city-picture.ts', "/{$name}: Sides = \\[(?:-?\\d+, ){{$index}}(-?\\d+)/"), range(0, 3));
}

/**
 * Where the page can draw the names while all of them show, in board units, in both languages: from beside an empty city
 * to beside the largest box that a city can have, and all between, and at the edges.
 *
 * @return list<array{float, float, float, float}> Left, top, right and bottom.
 */
function namesOnMap(): array
{
    ['cities' => $cities, 'links' => $links] = drawnWorld();
    $swedish = json_decode(projectFile('lang/sv.json'), true, flags: JSON_THROW_ON_ERROR);
    $lowestScale = numberOnMap('lib/map-view.ts', '/NAMES_SCALE = ([\d.]+)/');
    $beside = numberOnMap('lib/map-view.ts', '/NAME_GAP = \{ beside: ([\d.]+)/');
    $above = numberOnMap('lib/map-view.ts', '/NAME_GAP = \{ beside: [\d.]+, above: ([\d.]+)/');
    $line = numberOnMap('lib/city-picture.ts', '/NAME_LINE = (\d+)/');
    [$boardUnder, $boardAbove, $boardInside] = array_map(
        fn (string $name): float => numberOnMap('lib/city-picture.ts', "/BOARD_NAME_GAP = \\{[^}]*{$name}: (\\d+)/"),
        ['under', 'above', 'inside'],
    );
    $edgeUnder = numberOnMap('lib/city-picture.ts', '/EDGE_NAME_GAP = \{ under: (\d+)/');
    $edgeOver = numberOnMap('lib/city-picture.ts', '/EDGE_NAME_GAP = \{ under: \d+, over: (\d+)/');
    $size = numberOnMap('components/world-map.tsx', '/data-layer="names"\s+fontSize=\{(\d+)\}/');
    $outline = numberOnMap('components/world-map.tsx', '/data-layer="names"[^>]*?strokeWidth=\{([\d.]+)\}/') / 2;
    $names = array_column($cities, 'name', 'id');
    $places = array_column($cities, null, 'id');
    $ends = [];
    $boxes = [];

    foreach ($links as $link) {
        foreach (isset($link['edges']) ? [[0, 'from', 'to'], [1, 'to', 'from']] : [] as [$index, $here, $there]) {
            $ends[] = [$link['edges'][$index], $places[$link[$here]], $names[$link[$there]]];
        }
    }

    // Names keep their size in pixels, so closer than 1.5 they lie inside these.
    foreach ([$lowestScale, 0.75, 1, 1.5] as $scale) {
        foreach ([false, true] as $isSwedish) {
            $shown = fn (string $name): string => $isSwedish ? $swedish[$name] ?? $name : $name;
            $add = function (float $left, float $top, float $right, float $bottom) use (&$boxes, $scale, $outline): void {
                $boxes[] = [($left - $outline) / $scale, $top / $scale, ($right + $outline) / $scale, $bottom / $scale];
            };

            foreach ($cities as $city) {
                ['side' => $side, 'push' => $push] = $city['label'];
                $width = $size * widthOnMap($shown($city['name']));
                // As namePlace in map-view.ts.
                $sides = array_map(function (array $box) use ($scale, $side, $push, $width, $line, $beside, $above): array {
                    [$left, $top, $right, $bottom] = array_map(fn (float $part): float => $part * $scale, $box);
                    $aside = ($top + $bottom) / 2 - $line * $push + ($bottom - $top) * (0.5 - $push) * 0.6;

                    return match ($side) {
                        'n' => [-$width * $push, $top - $above - $line],
                        's' => [-$width * $push, $bottom + $above],
                        'e' => [$right + $beside, $aside],
                        'w' => [$left - $beside - $width, $aside],
                    };
                }, [boxOnMap('DOT'), boxOnMap('LARGEST')]);
                [$lefts, $tops] = [array_column($sides, 0), array_column($sides, 1)];
                $add($city['x'] * $scale + min($lefts), $city['y'] * $scale + min($tops), $city['x'] * $scale + max($lefts) + $width, $city['y'] * $scale + max($tops) + $line);
            }

            // As edgeNamePlaces in city-picture.ts. On the board a line goes on past the edge of the map.
            foreach (['BOARD', 'MIDDLE'] as $part) {
                [$start, $across, $height] = partOnMap($part);
                $isBoard = $part === 'BOARD';
                $shownEnds = array_map(function (array $end) use ($start, $across): array {
                    [[$x, $y], $city, $name] = $end;
                    $to = $x === 0 ? $start : $start + $across;

                    return [$to, $city['y'] + ($y - $city['y']) * ($to - $city['x']) / ($x - $city['x']), $name];
                }, $ends);

                foreach ($shownEnds as [$x, $y, $name]) {
                    $isLeft = $x === $start;
                    $near = array_column(array_filter($shownEnds, fn (array $end): bool => $end[0] === $x && abs($end[1] - $y) < 100), 1);
                    $middle = match (true) {
                        $isLeft || ($isBoard && count($near) === 1) => $y * $scale + ($isBoard ? $boardUnder : $edgeUnder),
                        $isBoard => $y === min($near) ? ($y - $boardAbove) * $scale : $height * $scale - $boardInside,
                        default => min($near) * $scale - $edgeOver - $line * count(array_filter($near, fn (float $other): bool => $other > $y)),
                    };
                    $width = $size * widthOnMap("‹ {$shown($name)}");
                    $inside = $isBoard ? $boardInside : 2;
                    $left = $isLeft ? $x * $scale + $inside : $x * $scale - $inside - $width;
                    $add($left, $middle - $line / 2, $left + $width, $middle + $line / 2);
                }
            }
        }
    }

    return $boxes;
}

/** Marks where the calm ground of a kind is, as large as the picture. */
function calmGround(string $kind, int $scale): GdImage
{
    [$start, $width, $height] = partOnMap('BOARD');
    $mask = imagecreate($width * $scale, $height * $scale);
    imagecolorallocate($mask, 0, 0, 0);
    $white = imagecolorallocate($mask, 255, 255, 255);
    // The coast line is dark so far from a route and from the middle of a city.
    [$besideRoute, $besideCity] = array_map(fn (int $index): int => (int) numberOnMap('map.py', "/^ROUTE_CLEAR, CITY_CLEAR = (?:\\d+, ){{$index}}(\\d+)/m", 'resources/art/four-fevers'), [0, 1]);
    $dot = fn (float $x, float $y, int $radius) => imagefilledellipse($mask, (int) round(($x - $start) * $scale), (int) round($y * $scale), 2 * $radius * $scale, 2 * $radius * $scale, $white);

    match ($kind) {
        'routes' => array_map(fn (array $link) => array_map(fn (array $line) => array_map(fn (array $point) => $dot(...[...$point, $besideRoute]), $line), pointsOfLink($link)), drawnWorld()['links']),
        'discs' => array_map(fn (array $city) => $dot($city['x'], $city['y'], $besideCity), drawnWorld()['cities']),
        'names' => array_map(fn (array $box) => imagefilledrectangle($mask, ...[(int) round(($box[0] - $start) * $scale), (int) round($box[1] * $scale), (int) round(($box[2] - $start) * $scale), (int) round($box[3] * $scale), $white]), namesOnMap()),
    };

    return $mask;
}

/**
 * The red, green and blue of every colour in the picture under the mask, each once.
 *
 * @return list<array{int, int, int}>
 */
function coloursUnder(GdImage $picture, GdImage $mask): array
{
    $seen = [];

    for ($y = 0; $y < imagesy($picture); $y++) {
        for ($x = 0; $x < imagesx($picture); $x++) {
            if (imagecolorat($mask, $x, $y) === 1) {
                $seen[imagecolorat($picture, $x, $y)] = true;
            }
        }
    }

    return array_map(fn (int $colour): array => [$colour >> 16 & 255, $colour >> 8 & 255, $colour & 255], array_keys($seen));
}

it('has each picture in its size and within its bytes, without metadata', function (string $name, int $width, int $height, int $most) {
    $file = base_path(WORLD_FILES."/{$name}");
    $content = file_get_contents($file);
    // How the two formats name the parts that hold them, and a colour profile.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml|ICCP|colrprof|colrrICC/', $content, $metadata);

    // Reads the header only, so it also works for AVIF.
    expect(array_slice(getimagesize($file), 0, 2))->toBe([$width, $height])
        ->and(strlen($content))->toBeLessThanOrEqual($most)
        ->and($metadata[0])->toBe([]);
})->with([
    'small AVIF' => ['map-small.avif', 1350, 900, 150_000],
    'small WebP' => ['map-small.webp', 1350, 900, 187_500],
    'large AVIF' => ['map-large.avif', 2700, 1800, 350_000],
    'large WebP' => ['map-large.webp', 2700, 1800, 437_500],
    'small wide front AVIF' => ['front-wide-1280.avif', 1280, 720, 130_000],
    'small wide front WebP' => ['front-wide-1280.webp', 1280, 720, 162_500],
    'large wide front AVIF' => ['front-wide-2560.avif', 2560, 1440, 260_000],
    'large wide front WebP' => ['front-wide-2560.webp', 2560, 1440, 325_000],
    'small tall front AVIF' => ['front-tall-720.avif', 720, 1280, 90_000],
    'small tall front WebP' => ['front-tall-720.webp', 720, 1280, 112_500],
    'large tall front AVIF' => ['front-tall-1080.avif', 1080, 1920, 160_000],
    'large tall front WebP' => ['front-tall-1080.webp', 1080, 1920, 200_000],
]);

it('is drawn from the cities and links that the game has now', function () {
    preg_match('/`map\.json` `([\da-f]{64})`/', projectFile('resources/art/four-fevers/SOURCES.md'), $drawnFrom);

    expect(hash('sha256', projectFile(WORLD_FILES.'/map.json')))
        ->toBe($drawnFrom[1] ?? null, 'map.json has changed since the world was drawn. Run resources/art/four-fevers/map.py again.');
});

it('measures the names with the same widths of letters as the page', function () {
    preg_match('/const LETTERS: [^=]+= \[(.+?)\n\];/s', projectFile('resources/js/games/four-fevers/lib/map-view.ts'), $table);
    preg_match_all("/\['([^']+)', ([\d.]+)\]/", $table[1] ?? '', $letters);

    expect(array_combine($letters[1], array_map(floatval(...), $letters[2])))->toBe(LETTER_WIDTHS)
        ->and(numberOnMap('lib/map-view.ts', '/WIDEST_LETTER = ([\d.]+)/'))->toBe(WIDEST_LETTER);
});

it('has every city on the land of its region', function () {
    $land = drawnLand();
    $cities = drawnWorld()['cities'];

    expect($cities)->toHaveCount(48)
        ->and(array_keys($land))->toEqualCanonicalizing(array_values(array_unique(array_column($cities, 'region'))))
        ->and(array_column(array_filter($cities, fn (array $city): bool => ! isOnLand($city['x'], $city['y'], $land[$city['region']])), 'id'))->toBe([]);
});

it('keeps every land route on land and leads every sea route over open water', function () {
    $land = array_merge(...array_values(drawnLand()));
    $links = drawnWorld()['links'];
    $failures = [];

    expect(array_count_values(array_column($links, 'kind')))->toEqual(['land' => 46, 'sea' => 44]);

    foreach ($links as $link) {
        foreach (pointsOfLink($link) as $points) {
            $longest = $stretch = 0.0;
            $before = null;
            $isOnLand = true;

            foreach ($points as [$x, $y]) {
                $isLand = isOnLand($x, $y, $land);
                $isOnLand = $isOnLand && $isLand;
                $stretch = $isLand || $before === null ? 0.0 : $stretch + hypot($x - $before[0], $y - $before[1]);
                $longest = max($longest, $stretch);
                $before = $isLand ? null : [$x, $y];
            }

            if ($link['kind'] === 'land' && ! $isOnLand) {
                $failures[] = "{$link['from']} to {$link['to']} runs into water";
            }

            if ($link['kind'] === 'sea' && $longest < 20) {
                $failures[] = sprintf('%s to %s has %.0f units of open water in one stretch, needs 20', $link['from'], $link['to'], $longest);
            }
        }
    }

    expect($failures)->toBe([]);
});

it('lets every route, disc and name stand out from the lightest pixel under it', function (string $file, string $kind, string $mark, float $needed) {
    $picture = imagecreatefromwebp(base_path(WORLD_FILES."/{$file}"));
    $colours = coloursUnder($picture, calmGround($kind, intdiv(imagesx($picture), partOnMap('BOARD')[1])));
    $tokens = tokenBlocks(TOKEN_FILE)['.four-fevers'];

    // A mask that marks nothing would make all of it pass.
    expect(count($colours))->toBeGreaterThan(1000);

    $lightest = max(array_map(fn (array $colour): float => luminance([...$colour, 1.0]), $colours));

    // Under 1 when the ground is lighter than the mark.
    expect((luminance(colourOf($tokens[$mark])) + 0.05) / ($lightest + 0.05))->toBeGreaterThanOrEqual($needed);
})->with(['map-small.webp', 'map-large.webp'])->with([
    'routes' => ['routes', '--color-board-line', 3],
    // A disc has a light line round it.
    'discs' => ['discs', '--color-board-line', 3],
    'names' => ['names', '--color-on-board', 4.5],
]);

it('answers a guest and a player without beta access with 404 for each picture', function (string $file) {
    $this->get("/games/four-fevers/map/{$file}")->assertNotFound();
    $this->actingAs(User::factory()->create())->get("/games/four-fevers/map/{$file}")->assertNotFound();
})->with(['map-small.avif', 'map-small.webp', 'map-large.avif', 'map-large.webp', 'objects.avif', 'objects.webp', 'cards.avif', 'cards.webp', 'front-wide-1280.avif', 'front-wide-1280.webp', 'front-wide-2560.avif', 'front-wide-2560.webp', 'front-tall-720.avif', 'front-tall-720.webp', 'front-tall-1080.avif', 'front-tall-1080.webp']);

it('sends a tester each picture, to be kept by their own browser only', function (string $file, string $type) {
    $response = $this->actingAs(User::factory()->betaTester()->create())->get("/games/four-fevers/map/{$file}")
        ->assertOk()
        ->assertHeader('Content-Type', $type)
        ->assertHeader('Cache-Control', 'immutable, max-age=31536000, private');

    expect($response->baseResponse->getFile()->getPathname())->toBe(base_path(WORLD_FILES."/{$file}"));
})->with([
    ['map-small.avif', 'image/avif'],
    ['map-small.webp', 'image/webp'],
    ['map-large.avif', 'image/avif'],
    ['map-large.webp', 'image/webp'],
    ['objects.avif', 'image/avif'],
    ['objects.webp', 'image/webp'],
    ['cards.avif', 'image/avif'],
    ['cards.webp', 'image/webp'],
    ['front-wide-1280.avif', 'image/avif'],
    ['front-wide-1280.webp', 'image/webp'],
    ['front-wide-2560.avif', 'image/avif'],
    ['front-wide-2560.webp', 'image/webp'],
    ['front-tall-720.avif', 'image/avif'],
    ['front-tall-720.webp', 'image/webp'],
    ['front-tall-1080.avif', 'image/avif'],
    ['front-tall-1080.webp', 'image/webp'],
]);

it('gives the page what lies where on the sheet of objects, and its addresses, which change with the files', function () {
    $game = $this->playAsGuest()->startMatch();

    $sheet = $this->get(route('four-fevers.matches.show', $game))->assertOk()->inertiaProps('map.sheet');

    $address = fn (string $type): string => "/games/four-fevers/map/objects.{$type}?v=".substr(hash('xxh128', projectFile(WORLD_FILES."/objects.{$type}")), 0, 8);

    expect($sheet)->toEqual([
        ...json_decode(projectFile(WORLD_FILES.'/objects.json'), true),
        'pictures' => ['avif' => $address('avif'), 'webp' => $address('webp')],
    ]);
});

it('gives the page the addresses of the sheet of drawings, which change with the files', function () {
    $game = $this->playAsGuest()->startMatch();

    $address = fn (string $type): string => "/games/four-fevers/map/cards.{$type}?v=".substr(hash('xxh128', projectFile(WORLD_FILES."/cards.{$type}")), 0, 8);

    expect($this->get(route('four-fevers.matches.show', $game))->assertOk()->inertiaProps('map.cards'))
        ->toBe(['avif' => $address('avif'), 'webp' => $address('webp')]);
});

it('has no other file at that address', function (string $file) {
    $this->actingAs(User::factory()->betaTester()->create())->get("/games/four-fevers/map/{$file}")->assertNotFound();
})->with(['land.json', 'map.json', 'map-small.png', 'map-smallxwebp', 'map-large-avif', 'map-small/webp', '..%2Fmap-small.webp', 'objects.json', 'objects.png', 'objects-webp', 'map-objects.webp', 'pieces.webp', 'cards.png', 'map-cards.webp', 'front-wide.webp', 'front-wide-720.webp', 'front-tall-1280.avif', 'front-wide-1280.png', 'release/lid-448.webp']);

it('gives the page the land, and addresses of the pictures that change with the files', function () {
    $game = $this->playAsGuest()->startMatch();
    $map = $this->get(route('four-fevers.matches.show', $game))->assertOk()->inertiaProps('map');

    expect($map['land'])->toBe(json_decode(projectFile(WORLD_FILES.'/land.json'), true));

    foreach (['avif', 'webp'] as $type) {
        foreach (['small', 'large'] as $size) {
            $file = "map-{$size}.{$type}";
            $version = substr(hash('xxh128', projectFile(WORLD_FILES."/{$file}")), 0, 8);

            expect($map['pictures'][$type][$size])->toBe("/games/four-fevers/map/{$file}?v={$version}");
            $this->get($map['pictures'][$type][$size])->assertOk();
        }
    }
});
