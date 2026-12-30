<?php

use App\Models\User;

/*
 * The drawn world under the routes. resources/art/four-fevers/map.py makes and measures it. Not every PHP decodes AVIF,
 * so the pixels are read from the WebP files. The script makes the same checks on all four.
 */

const WORLD_FILES = 'resources/games/four-fevers';
const WORLD_FEVERS = ['ember', 'glass', 'moss', 'static'];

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

/** A number from the code of the page. It fails when it is gone, so nothing is measured with an old one. */
function numberOnMap(string $file, string $pattern): float
{
    if (preg_match($pattern, projectFile("resources/js/games/four-fevers/{$file}"), $match) !== 1) {
        throw new RuntimeException("{$file} no longer holds {$pattern}. Read it here in its new form.");
    }

    return (float) $match[1];
}

/** How wide a name is in em. The widths were measured in Familjen Grotesk 600 and rounded up, so it is never less than drawn. */
function widthOnMap(string $name): float
{
    $widths = [' ' => 0.2, 'ijl' => 0.26, 'tf' => 0.33, '‹›r' => 0.39, 'sz' => 0.48, 'yLxvc' => 0.52, 'ekoóö' => 0.55, 'ughnabdpqT' => 0.58, 'SPBRAVKC' => 0.63, 'DGH' => 0.68, 'N' => 0.71, 'w' => 0.8, 'm' => 0.85];

    return array_sum(array_map(
        fn (string $letter): float => array_find($widths, fn (float $width, string $letters): bool => str_contains($letters, $letter)) ?? 0.9,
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
    $edgeUnder = numberOnMap('lib/city-picture.ts', '/EDGE_NAME_GAP = \{ under: (\d+)/');
    $edgeOver = numberOnMap('lib/city-picture.ts', '/EDGE_NAME_GAP = \{ under: \d+, over: (\d+)/');
    $size = numberOnMap('components/world-map.tsx', '/data-layer="names"\s+fontSize=\{(\d+)\}/');
    $outline = numberOnMap('components/world-map.tsx', '/data-layer="names"[^>]*?strokeWidth=\{([\d.]+)\}/') / 2;
    $names = array_column($cities, 'name', 'id');
    $ends = [];
    $boxes = [];

    foreach ($links as $link) {
        if (isset($link['edges'])) {
            array_push($ends, [...$link['edges'][0], $names[$link['to']]], [...$link['edges'][1], $names[$link['from']]]);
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
                $places = array_map(function (array $box) use ($scale, $side, $push, $width, $line, $beside, $above): array {
                    [$left, $top, $right, $bottom] = array_map(fn (float $part): float => $part * $scale, $box);
                    $aside = ($top + $bottom) / 2 - $line * $push + ($bottom - $top) * (0.5 - $push) * 0.6;

                    return match ($side) {
                        'n' => [-$width * $push, $top - $above - $line],
                        's' => [-$width * $push, $bottom + $above],
                        'e' => [$right + $beside, $aside],
                        'w' => [$left - $beside - $width, $aside],
                    };
                }, [boxOnMap('DOT'), boxOnMap('LARGEST')]);
                [$lefts, $tops] = [array_column($places, 0), array_column($places, 1)];
                $add($city['x'] * $scale + min($lefts), $city['y'] * $scale + min($tops), $city['x'] * $scale + max($lefts) + $width, $city['y'] * $scale + max($tops) + $line);
            }

            // As edgeNamePlaces in city-picture.ts.
            foreach ($ends as [$x, $y, $name]) {
                $near = array_column(array_filter($ends, fn (array $end): bool => $end[0] === $x && abs($end[1] - $y) < 60), 1);
                $middle = $x === 0
                    ? $y * $scale + $edgeUnder
                    : min($near) * $scale - $edgeOver - $line * count(array_filter($near, fn (int $other): bool => $other > $y));
                $width = $size * widthOnMap("‹ {$shown($name)}");
                $left = $x === 0 ? 2 : $x * $scale - 2 - $width;
                $add($left, $middle - $line / 2, $left + $width, $middle + $line / 2);
            }
        }
    }

    return $boxes;
}

/** Marks where the calm ground of a kind is, as large as the picture. */
function calmGround(string $kind, int $scale): GdImage
{
    $mask = imagecreate(1200 * $scale, 900 * $scale);
    imagecolorallocate($mask, 0, 0, 0);
    $white = imagecolorallocate($mask, 255, 255, 255);
    $dot = fn (float $x, float $y, int $radius) => imagefilledellipse($mask, (int) round($x * $scale), (int) round($y * $scale), 2 * $radius * $scale, 2 * $radius * $scale, $white);

    match ($kind) {
        // The room that the drawing leaves beside a route and round a city.
        'routes' => array_map(fn (array $link) => array_map(fn (array $line) => array_map(fn (array $point) => $dot(...[...$point, 16]), $line), pointsOfLink($link)), drawnWorld()['links']),
        'fevers' => array_map(fn (array $city) => $dot($city['x'], $city['y'], 34), drawnWorld()['cities']),
        'names' => array_map(fn (array $box) => imagefilledrectangle($mask, ...[...array_map(fn (float $side): int => (int) round($side * $scale), $box), $white]), namesOnMap()),
    };

    return $mask;
}

/**
 * The red, green, blue and opacity of every colour in the picture under the mask, each once. GD halves the levels of the
 * opacity, which moves a colour by less than a level.
 *
 * @return list<array{int, int, int, float}>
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

    return array_map(fn (int $colour): array => [$colour >> 16 & 255, $colour >> 8 & 255, $colour & 255, 1 - ($colour >> 24) / 127], array_keys($seen));
}

/**
 * The luminance of the lightest of the colours, when they lie on this ground and under this layer of the lamp.
 *
 * @param  list<array{int, int, int, float}>  $colours
 * @param  array{float, float, float, float}  $ground
 */
function lightestOver(array $colours, array $ground, ?string $cover): float
{
    // Red, green and blue in steps of an eighth, rounded up, because there are too many colours for the formula.
    static $steps = array_map(fn (array $channel): array => array_map(
        fn (int $step): float => luminance([...array_map(fn (int $part): float => $part * $step / 8, $channel), 1.0]),
        range(0, 2040),
    ), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    [$red, $green, $blue, $dim] = $cover === null ? [0, 0, 0, 0] : colourOf($cover);
    [$groundRed, $groundGreen, $groundBlue] = $ground;
    $lightest = 0.0;

    foreach ($colours as [$r, $g, $b, $opacity]) {
        $through = 1 - $opacity;
        $lightest = max(
            $lightest,
            $steps[0][(int) ceil(8 * (($r * $opacity + $groundRed * $through) * (1 - $dim) + $red * $dim) - 1e-6)]
            + $steps[1][(int) ceil(8 * (($g * $opacity + $groundGreen * $through) * (1 - $dim) + $green * $dim) - 1e-6)]
            + $steps[2][(int) ceil(8 * (($b * $opacity + $groundBlue * $through) * (1 - $dim) + $blue * $dim) - 1e-6)],
        );
    }

    return $lightest;
}

it('has the four pictures in their size and within their bytes, with transparency and without metadata', function (string $name, int $width, int $height, int $most, string $transparency) {
    $file = base_path(WORLD_FILES."/{$name}");
    $content = file_get_contents($file);
    // How the two formats name the parts that hold them, and a colour profile.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml|ICCP|colrprof|colrrICC/', $content, $metadata);

    // Reads the header only, so it also works for AVIF.
    expect(array_slice(getimagesize($file), 0, 2))->toBe([$width, $height])
        ->and(strlen($content))->toBeLessThanOrEqual($most)
        ->and($content)->toContain($transparency)
        ->and($metadata[0])->toBe([]);
})->with([
    'small AVIF' => ['map-1200.avif', 1200, 900, 150_000, 'auxiliary:alpha'],
    'small WebP' => ['map-1200.webp', 1200, 900, 187_500, 'ALPH'],
    'large AVIF' => ['map-2400.avif', 2400, 1800, 350_000, 'auxiliary:alpha'],
    'large WebP' => ['map-2400.webp', 2400, 1800, 437_500, 'ALPH'],
]);

it('is drawn from the cities and links that the game has now', function () {
    preg_match('/`map\.json` `([\da-f]{64})`/', projectFile('resources/art/four-fevers/SOURCES.md'), $drawnFrom);

    expect(hash('sha256', projectFile(WORLD_FILES.'/map.json')))
        ->toBe($drawnFrom[1] ?? null, 'map.json has changed since the world was drawn. Run resources/art/four-fevers/map.py again.');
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

it('lets every route, fever and name stand out from the lightest pixel under it, over each fever and wherever the lamp stands', function (string $file, string $kind, array $marks, float $needed) {
    $picture = imagecreatefromwebp(base_path(WORLD_FILES."/{$file}"));
    $colours = coloursUnder($picture, calmGround($kind, intdiv(imagesx($picture), 1200)));
    $tokens = tokenBlocks(TOKEN_FILE)['.four-fevers'];
    $darkest = min(array_map(fn (string $mark): float => luminance(colourOf($tokens[$mark])), $marks));
    $failures = [];

    // A mask that marks nothing would make all of it pass.
    expect(count($colours))->toBeGreaterThan(1000);

    foreach (['--color-felt', ...array_map(fn (string $fever): string => "--color-land-{$fever}", WORLD_FEVERS)] as $ground) {
        foreach (['no lamp' => null, 'lit' => $tokens['--lamp-felt'], 'in the shade' => $tokens['--lamp-felt-shade']] as $light => $cover) {
            // Under 1 when the ground is lighter than the mark.
            $measured = ($darkest + 0.05) / (lightestOver($colours, colourOf($tokens[$ground]), $cover) + 0.05);

            if ($measured < $needed) {
                $failures[] = sprintf('%s over %s, %s: %.2f, needs %.1f', $kind, $ground, $light, $measured, $needed);
            }
        }
    }

    expect($failures)->toBe([]);
})->with(['map-1200.webp', 'map-2400.webp'])->with([
    'routes' => ['routes', ['--color-board-line'], 3],
    'fevers' => ['fevers', array_map(fn (string $fever): string => "--color-fever-{$fever}", WORLD_FEVERS), 3],
    'names' => ['names', ['--color-on-board'], 4.5],
]);

it('shows the fever of each region through the drawing, and ends clear at the edges', function (string $file) {
    $picture = imagecreatefromwebp(base_path(WORLD_FILES."/{$file}"));
    [$width, $height] = [imagesx($picture), imagesy($picture)];
    $scale = $width / 1200;
    $clear = fn (int $x, int $y): float => (imagecolorat($picture, $x, $y) >> 24) / 127;
    $edges = [];

    // What is clear shows that share of the difference between two fevers.
    foreach (drawnLand() as $region => $shapes) {
        $shown = [];

        for ($y = 5; $y < 900; $y += 10) {
            for ($x = 5; $x < 1200; $x += 10) {
                if (isOnLand($x, $y, $shapes)) {
                    $shown[] = $clear((int) ($x * $scale), (int) ($y * $scale));
                }
            }
        }

        sort($shown);
        expect(count($shown))->toBeGreaterThan(100)
            ->and($shown[intdiv(count($shown), 2)])->toBeGreaterThan(0.5, "Most of {$region} hides its fever.");
    }

    foreach (range(0, $width - 1) as $x) {
        array_push($edges, $clear($x, 0), $clear($x, $height - 1));
    }

    foreach (range(0, $height - 1) as $y) {
        array_push($edges, $clear(0, $y), $clear($width - 1, $y));
    }

    expect(min($edges))->toEqual(1);
})->with(['map-1200.webp', 'map-2400.webp']);

it('answers a guest and a player without beta access with 404 for each picture', function (string $file) {
    $this->get("/games/four-fevers/map/{$file}")->assertNotFound();
    $this->actingAs(User::factory()->create())->get("/games/four-fevers/map/{$file}")->assertNotFound();
})->with(['map-1200.avif', 'map-1200.webp', 'map-2400.avif', 'map-2400.webp', 'objects.avif', 'objects.webp']);

it('sends a tester each picture, to be kept by their own browser only', function (string $file, string $type) {
    $response = $this->actingAs(User::factory()->betaTester()->create())->get("/games/four-fevers/map/{$file}")
        ->assertOk()
        ->assertHeader('Content-Type', $type)
        ->assertHeader('Cache-Control', 'immutable, max-age=31536000, private');

    expect($response->baseResponse->getFile()->getPathname())->toBe(base_path(WORLD_FILES."/{$file}"));
})->with([
    ['map-1200.avif', 'image/avif'],
    ['map-1200.webp', 'image/webp'],
    ['map-2400.avif', 'image/avif'],
    ['map-2400.webp', 'image/webp'],
    ['objects.avif', 'image/avif'],
    ['objects.webp', 'image/webp'],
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

it('has no other file at that address', function (string $file) {
    $this->actingAs(User::factory()->betaTester()->create())->get("/games/four-fevers/map/{$file}")->assertNotFound();
})->with(['land.json', 'map.json', 'map-1200.png', 'map-1200xwebp', 'map-2400-avif', 'map-1200/webp', '..%2Fmap-1200.webp', 'objects.json', 'objects.png', 'objects-webp', 'map-objects.webp', 'pieces.webp']);

it('gives the page the land, and addresses of the pictures that change with the files', function () {
    $game = $this->playAsGuest()->startMatch();
    $map = $this->get(route('four-fevers.matches.show', $game))->assertOk()->inertiaProps('map');

    expect($map['land'])->toBe(json_decode(projectFile(WORLD_FILES.'/land.json'), true));

    foreach (['avif', 'webp'] as $type) {
        foreach (['small' => 1200, 'large' => 2400] as $size => $width) {
            $file = "map-{$width}.{$type}";
            $version = substr(hash('xxh128', projectFile(WORLD_FILES."/{$file}")), 0, 8);

            expect($map['pictures'][$type][$size])->toBe("/games/four-fevers/map/{$file}?v={$version}");
            $this->get($map['pictures'][$type][$size])->assertOk();
        }
    }
});
