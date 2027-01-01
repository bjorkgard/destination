<?php

use App\Games\FourFevers\Event;
use App\Games\FourFevers\Role;
use Illuminate\Filesystem\Filesystem;
use Symfony\Component\Process\Process;

/*
 * The sheet that the 3D objects of the board are cut out of, and the file that says what lies where on it.
 * resources/art/four-fevers/objects.py makes and measures them. This PHP cannot decode an AVIF, so of that file only the
 * header and the parts are read here. The script decodes both, and compares each cell with its render.
 *
 * Last comes the sheet of the drawings on the cards, which SOURCES.md beside that script says how to make.
 */

const OBJECT_FOLDER = 'resources/games/four-fevers';
const DRAWING_FOLDER = 'resources/art/four-fevers/cards';
const OBJECT_FEVERS = ['ember', 'glass', 'moss', 'static'];
const VEHICLES = ['plane', 'boat', 'helicopter'];

/** @return array{width: int, height: int, objects: array<string, array{cell: list<int>, covers: list<float>, body: list<float>, shadow: array{cell: list<int>, covers: list<float>}}>} */
function objectSheet(): array
{
    return json_decode(projectFile(OBJECT_FOLDER.'/objects.json'), true, flags: JSON_THROW_ON_ERROR);
}

/** @return array<string, array{cell: list<int>, covers: list<float>}> The cells of the objects, and those of their shadows. */
function objectCells(): array
{
    $cells = [];

    foreach (objectSheet()['objects'] as $name => $object) {
        $cells[$name] = $object;
        $cells["the shadow of {$name}"] = $object['shadow'];
    }

    return $cells;
}

function objectPicture(): GdImage
{
    return imagecreatefromstring(projectFile(OBJECT_FOLDER.'/objects.webp'));
}

/** How much a pixel covers, from 0 to 1. */
function coverAt(GdImage $picture, int $x, int $y): float
{
    return 1 - (imagecolorat($picture, $x, $y) >> 24) / 127;
}

/**
 * The pixels of a cell that cover more than so much, in units of the board from the point where the object stands.
 *
 * @param  array{cell: list<int>, covers: list<float>}  $cell
 * @return array{list<float>, list<float>} How far to the right each lies, and how far down.
 */
function pointsOf(GdImage $picture, array $cell, float $least): array
{
    ['cell' => [$x, $y, $width, $height], 'covers' => [$left, $top, $right]] = $cell;
    $unit = ($right - $left) / $width;
    $points = [[], []];

    for ($down = 0; $down < $height; $down++) {
        for ($across = 0; $across < $width; $across++) {
            if (coverAt($picture, $x + $across, $y + $down) > $least) {
                $points[0][] = $left + ($across + 0.5) * $unit;
                $points[1][] = $top + ($down + 0.5) * $unit;
            }
        }
    }

    return $points;
}

/**
 * How far the red, green and blue of a colour lie from grey, whatever its lightness.
 *
 * @param  list<float>  $colour
 * @return list<float>
 */
function castOf(array $colour): array
{
    $light = array_sum(array_slice($colour, 0, 3));

    return array_map(fn (float $part): float => $part / $light - 1 / 3, array_slice($colour, 0, 3));
}

/** @return list<float> The cast of the mean colour of an object. */
function objectCast(GdImage $picture, string $name): array
{
    [$x, $y, $width, $height] = objectSheet()['objects'][$name]['cell'];
    $sum = [0.0, 0.0, 0.0];

    for ($down = $y; $down < $y + $height; $down++) {
        for ($across = $x; $across < $x + $width; $across++) {
            if (coverAt($picture, $across, $down) >= 0.5) {
                $colour = imagecolorat($picture, $across, $down);
                $sum = [$sum[0] + ($colour >> 16 & 255), $sum[1] + ($colour >> 8 & 255), $sum[2] + ($colour & 255)];
            }
        }
    }

    return castOf($sum);
}

/** @param list<float> $cast */
function strengthOf(array $cast): float
{
    return hypot(hypot($cast[0], $cast[1]), $cast[2]);
}

/**
 * The name of the colour that a cast leans to most.
 *
 * @param  list<float>  $cast
 * @param  array<string, string>  $colours
 */
function leansTo(array $cast, array $colours): string
{
    $near = array_map(function (string $colour) use ($cast): float {
        $other = castOf(colourOf($colour));

        return ($cast[0] * $other[0] + $cast[1] * $other[1] + $cast[2] * $other[2]) / strengthOf($other);
    }, $colours);

    return array_search(max($near), $near, true);
}

/**
 * The parts that a file consists of, without what lies inside them: the boxes of an AVIF or the chunks of a WebP. Null when
 * their lengths do not add up to the file.
 *
 * @return list<array{string, string}>|null The name and the content of each part.
 */
function partsOf(string $file): ?array
{
    $isWebp = str_starts_with($file, 'RIFF');
    $parts = [];

    for ($at = $isWebp ? 12 : 0; $at < strlen($file); $at += $length) {
        if ($at + 8 > strlen($file)) {
            return null;
        }

        // A chunk has its name first, counts its content only and is filled up to an even length. A box counts itself too.
        ['length' => $length, 'name' => $name] = unpack($isWebp ? 'a4name/Vlength' : 'Nlength/a4name', $file, $at);
        $length += $isWebp ? 8 + $length % 2 : 0;

        if ($length < 8 || $at + $length > strlen($file)) {
            return null;
        }

        $parts[] = [$name, substr($file, $at + 8, $length - 8)];
    }

    return $parts;
}

/**
 * EXIF, XMP and colour profiles: a chunk of their own in a WebP, and in an AVIF an item or a colour box that `meta` lists.
 *
 * @return list<string>
 */
function metadataOf(string $file): array
{
    $found = [];

    foreach (partsOf($file) ?? [] as [$name, $content]) {
        if (in_array($name, ['EXIF', 'XMP ', 'ICCP'], true)) {
            $found[] = $name;
        }

        if ($name === 'meta') {
            preg_match_all('/infe.{8}\K(?:Exif|mime)|colr\K(?:prof|rICC)/s', $content, $listed);
            array_push($found, ...$listed[0]);
        }
    }

    return $found;
}

/**
 * A piece at one pixel for each unit of the board, in a square of 100 with the point where it stands at 50, 70.
 *
 * @return array{pixels: array<int, true>, light: float} The pixels that it covers, and their mean luminance.
 */
function pieceOnBoard(GdImage $picture, string $name): array
{
    ['cell' => [$x, $y, $width, $height], 'covers' => [$left, $top, $right, $bottom]] = objectSheet()['objects'][$name];
    $board = imagecreatetruecolor(100, 100);
    imagealphablending($board, false);
    imagefill($board, 0, 0, 127 << 24);
    imagecopyresampled($board, $picture, (int) round(50 + $left), (int) round(70 + $top), $x, $y, (int) round($right - $left), (int) round($bottom - $top), $width, $height);
    $pixels = [];
    $light = 0;

    foreach (range(0, 99) as $down) {
        foreach (range(0, 99) as $across) {
            if (coverAt($board, $across, $down) >= 0.5) {
                $colour = imagecolorat($board, $across, $down);
                $pixels[$down * 100 + $across] = true;
                $light += luminance([$colour >> 16 & 255, $colour >> 8 & 255, $colour & 255, 1.0]);
            }
        }
    }

    return ['pixels' => $pixels, 'light' => $light / max(count($pixels), 1)];
}

/** Why two pieces cannot be told apart without colour, or null if they can. */
function likeness(GdImage $picture, string $one, string $other): ?string
{
    [$first, $second] = [pieceOnBoard($picture, $one), pieceOnBoard($picture, $other)];
    $both = count(array_intersect_key($first['pixels'], $second['pixels']));
    $outline = 1 - $both / max(count($first['pixels'] + $second['pixels']), 1);
    $lights = [$first['light'] + 0.05, $second['light'] + 0.05];
    $lightness = max($lights) / min($lights);

    return $outline >= 0.3 || $lightness >= 1.3
        ? null
        : sprintf('%s and %s: %d%% of the outline differs, and the lightness by %.2f', $one, $other, $outline * 100, $lightness);
}

/** @return list<string> The names of the drawings in the order of their cells, as the page reads them. */
function drawingCells(): array
{
    preg_match('/const CELLS[^=]*= \[(.*?)\]/s', projectFile('resources/js/games/four-fevers/components/card-picture.tsx'), $list);
    preg_match_all("/'([a-z-]+)'/", $list[1] ?? '', $names);

    return $names[1];
}

/**
 * The colours of a part of a picture, in 12 x 8 squares.
 *
 * @return list<int> The red, green and blue of each square.
 */
function coarseColours(GdImage $picture, int $x, int $y, int $width, int $height): array
{
    $small = imagecreatetruecolor(12, 8);
    imagecopyresampled($small, $picture, 0, 0, $x, $y, 12, 8, $width, $height);
    $colours = [];

    foreach (range(0, 7) as $down) {
        foreach (range(0, 11) as $across) {
            $colour = imagecolorat($small, $across, $down);
            array_push($colours, $colour >> 16 & 255, $colour >> 8 & 255, $colour & 255);
        }
    }

    return $colours;
}

it('is one sheet in two formats, whole, as large as objects.json says, within its bytes and without metadata', function (string $file, int $type, int $most) {
    $content = projectFile(OBJECT_FOLDER."/{$file}");
    $header = getimagesizefromstring($content);
    ['width' => $width, 'height' => $height] = objectSheet();

    expect(array_slice($header ?: [], 0, 3))->toBe([$width, $height, $type])
        ->and(strlen($content))->toBeLessThanOrEqual($most)
        ->and(partsOf($content))->not->toBeNull('the file is cut off')
        ->and(metadataOf($content))->toBe([]);
})->with([
    'AVIF' => ['objects.avif', IMAGETYPE_AVIF, 195_500],
    'WebP' => ['objects.webp', IMAGETYPE_WEBP, 331_000],
]);

it('has four fevers in three bodies, living and cured, the ground of each, four pawns, a station, two markers, the vials and three vehicles in eight directions', function () {
    $names = ['station', 'marker-outbreaks', 'marker-rate', ...array_map(fn (int $seat): string => "pawn-{$seat}", range(0, 3))];

    foreach (OBJECT_FEVERS as $fever) {
        foreach (['', '-cured'] as $state) {
            array_push($names, ...array_map(fn (int|string $which): string => "{$fever}{$state}-{$which}", [0, 1, 2, 'ground']));
        }

        array_push($names, "vial-{$fever}", "vial-{$fever}-full");
    }

    foreach (VEHICLES as $vehicle) {
        array_push($names, ...array_map(fn (int $direction): string => "{$vehicle}-{$direction}", range(0, 7)));
    }

    expect(array_keys(objectSheet()['objects']))->toEqualCanonicalizing($names);
});

it('has something in every cell, a clear edge round it and no cell on another', function () {
    $picture = objectPicture();
    ['width' => $sheetWidth, 'height' => $sheetHeight] = objectSheet();
    $faults = [];
    // A string, since a list with each pixel of the sheet does not fit in the memory that PHP has by default.
    $taken = str_repeat('.', $sheetWidth * $sheetHeight);

    foreach (objectCells() as $name => ['cell' => [$x, $y, $width, $height]]) {
        if (min($x, $y) < 0 || $x + $width > $sheetWidth || $y + $height > $sheetHeight) {
            $faults[] = "{$name} lies outside the sheet";

            continue;
        }

        [$filled, $edge, $isOnAnother] = [0, 0.0, false];

        for ($down = $y; $down < $y + $height; $down++) {
            for ($across = $x; $across < $x + $width; $across++) {
                $cover = coverAt($picture, $across, $down);
                $filled += $cover > 0.1 ? 1 : 0;
                $isOnAnother = $isOnAnother || $taken[$down * $sheetWidth + $across] === 'x';
                $taken[$down * $sheetWidth + $across] = 'x';

                if (in_array($across, [$x, $x + $width - 1], true) || in_array($down, [$y, $y + $height - 1], true)) {
                    $edge = max($edge, $cover);
                }
            }
        }

        // A thin ring fills least, about a quarter of its cell. The packing of the file may leave a little at the edge.
        if ($filled < 0.12 * $width * $height || $edge > 0.14 || $isOnAnother) {
            $faults[] = sprintf('%s: %d%% filled, %.2f at the edge%s', $name, 100 * $filled / ($width * $height), $edge, $isOnAnother ? ', on another cell' : '');
        }
    }

    expect($faults)->toBe([]);
});

it('says truly how large each cell is on the board, and where the body of the object lies in it', function () {
    $picture = objectPicture();
    $faults = [];

    foreach (objectCells() as $name => ['cell' => [, , $width, $height], 'covers' => $covers]) {
        if (abs($width / ($covers[2] - $covers[0]) - $height / ($covers[3] - $covers[1])) > 0.001) {
            $faults[] = "{$name} would be stretched";
        }
    }

    foreach (objectSheet()['objects'] as $name => $object) {
        [$across, $down] = pointsOf($picture, $object, 0.1);
        $drawn = [min($across), min($down), max($across), max($down)];
        $off = max(array_map(fn (float $seen, float $said): float => abs($seen - $said), $drawn, $object['body']));

        // In units of the board, of which the largest piece has 63. A tip is thinner than a pixel.
        if ($off > 2.2) {
            $faults[] = sprintf('the body of %s is %.1f units off', $name, $off);
        }
    }

    expect($faults)->toBe([]);
});

it('has the colour of its own fever in each piece and living ground, and is paler when cured', function (string $fever) {
    $picture = objectPicture();
    $tokens = tokenBlocks(TOKEN_FILE)['.four-fevers'];
    $colours = array_combine(OBJECT_FEVERS, array_map(fn (string $name): string => $tokens["--color-fever-{$name}"], OBJECT_FEVERS));

    foreach ([0, 1, 2, 'ground'] as $which) {
        [$living, $cured] = [objectCast($picture, "{$fever}-{$which}"), objectCast($picture, "{$fever}-cured-{$which}")];

        expect(leansTo($living, $colours))->toBe($fever, "{$fever}-{$which}")
            ->and(strengthOf($cured))->toBeLessThan(0.75 * strengthOf($living), "{$fever}-cured-{$which}");

        // Cured ground is ash and moss, and has no colour of its own.
        if ($which !== 'ground') {
            expect(leansTo($cured, $colours))->toBe($fever, "{$fever}-cured-{$which}");
        }
    }
})->with(OBJECT_FEVERS);

it('has the colour of its own seat in each pawn', function () {
    $picture = objectPicture();
    $tokens = tokenBlocks(TOKEN_FILE)['@theme static'];
    $casts = array_map(fn (int $seat): array => objectCast($picture, "pawn-{$seat}"), range(0, 3));
    $colours = ['1' => $tokens['--color-player-1'], '2' => $tokens['--color-player-2'], '3' => $tokens['--color-player-3']];

    // The first seat is white, which leans nowhere.
    expect(strengthOf($casts[0]))->toBeLessThan(0.5 * min(array_map(strengthOf(...), array_slice($casts, 1))));

    foreach ([1, 2, 3] as $seat) {
        expect((int) leansTo($casts[$seat], $colours))->toBe($seat);
    }
});

it('has the colour of its track in each marker, and of its fever in each vial', function () {
    $picture = objectPicture();
    $tokens = tokenBlocks(TOKEN_FILE)['.four-fevers'];
    $markers = ['outbreaks' => $tokens['--color-marker-outbreaks'], 'rate' => $tokens['--color-marker-rate']];
    $fevers = array_combine(OBJECT_FEVERS, array_map(fn (string $name): string => $tokens["--color-fever-{$name}"], OBJECT_FEVERS));

    foreach (array_keys($markers) as $track) {
        expect(leansTo(objectCast($picture, "marker-{$track}"), $markers))->toBe($track);
    }

    foreach (OBJECT_FEVERS as $fever) {
        expect(leansTo(objectCast($picture, "vial-{$fever}-full"), $fevers))->toBe($fever);
    }
});

it('has a calm top in each marker, on which the number has at least 4.5:1', function (string $name) {
    $picture = objectPicture();
    ['cell' => [$x, $y, $width], 'covers' => [$left, $top, $right]] = objectSheet()['objects'][$name];
    $number = luminance(colourOf(tokenBlocks(TOKEN_FILE)['.four-fevers']['--color-print']));
    $unit = $width / ($right - $left);
    $lights = [];

    // The largest number covers 12 x 16 units round a point 6 units over the place, RISE in board-places.tsx.
    foreach (range((int) ((-14 - $top) * $unit), (int) ((2 - $top) * $unit)) as $down) {
        foreach (range((int) ((-6 - $left) * $unit), (int) ((6 - $left) * $unit)) as $across) {
            $colour = imagecolorat($picture, $x + $across, $y + $down);
            $lights[] = luminance([$colour >> 16 & 255, $colour >> 8 & 255, $colour & 255, 1.0]);
        }
    }

    expect((min($lights) + 0.05) / ($number + 0.05))->toBeGreaterThanOrEqual(4.5)
        ->and((max($lights) + 0.05) / (min($lights) + 0.05))->toBeLessThan(1.5);
})->with(['marker-outbreaks', 'marker-rate']);

it('shows an empty and a full vial that can be told apart without colour', function () {
    $picture = objectPicture();

    foreach (OBJECT_FEVERS as $fever) {
        $empty = pieceOnBoard($picture, "vial-{$fever}")['light'] + 0.05;
        $full = pieceOnBoard($picture, "vial-{$fever}-full")['light'] + 0.05;

        expect($full / $empty)->toBeGreaterThan(1.5, $fever);
    }
});

it('stands on its point, with a shadow that starts at its foot and falls away from the lamp', function (string $name) {
    $picture = objectPicture();
    $object = objectSheet()['objects'][$name];
    [$left, , $right, $bottom] = $object['body'];
    [$across, $down] = pointsOf($picture, $object, 0.5);
    [$shadeAcross, $shadeDown] = pointsOf($picture, $object['shadow'], 0.5);

    // The point lies in the middle of the foot, so the shadow begins as far behind it as the body comes in front of it.
    expect(abs($left + $right) / 2)->toBeLessThan(6)
        ->and($bottom + min($shadeDown))->toBeBetween(-13, 5);

    if (str_ends_with($name, 'ground')) {
        // Ground is flat, so its shadow lies round it.
        expect(abs(min($shadeAcross) + max($shadeAcross)) / 2)->toBeLessThan(6);

        return;
    }

    // The lamp stands behind to the left. It throws a shadow no farther than 1.2 times the height, measured from the top.
    $reach = max(array_map(fn (float $x, float $y): float => $x - 1.2 * $y, $across, $down));

    expect(min($shadeAcross))->toBeBetween($left - 2, 0)
        ->and(max($shadeAcross))->toBeGreaterThan($right)
        ->and(max($shadeDown))->toBeGreaterThan($bottom - 1)
        ->and(max($shadeAcross) - $reach)->toBeBetween(-24, 3);
})->with(function (): iterable {
    foreach (array_keys(objectSheet()['objects']) as $name) {
        if (! in_array(strstr($name, '-', true), VEHICLES, true)) {
            yield $name => [$name];
        }
    }
});

it('has the middle of each vehicle on its point, 40 units long, with a shadow that falls away from the lamp', function (string $vehicle) {
    $picture = objectPicture();
    $faults = [];

    foreach (range(0, 7) as $direction) {
        $object = objectSheet()['objects']["{$vehicle}-{$direction}"];
        [$left, $top, $right, $bottom] = $object['body'];
        [$shadeAcross, $shadeDown] = pointsOf($picture, $object['shadow'], 0.5);
        [$width, $height] = [$right - $left, $bottom - $top];
        // To the right and to the left it is as wide as it is long. Up and down its height adds to its length.
        $isLong = match ($direction % 4) {
            0 => abs($width - 40) < 1,
            2 => $height > 39 && $height < 56,
            default => max($width, $height) > 28 && max($width, $height) < 50,
        };

        if (! $isLong) {
            $faults[] = sprintf('%d is %.1f x %.1f units', $direction, $width, $height);
        }

        if (abs($left + $right) / 2 > 4 || abs($top + $bottom) / 2 > 4) {
            $faults[] = sprintf('%d has its middle at %.1f, %.1f', $direction, ($left + $right) / 2, ($top + $bottom) / 2);
        }

        // It stands on the board, so the shadow begins under it and comes out on the side that the lamp does not reach.
        if (min($shadeAcross) < $left - 2 || min($shadeAcross) > 0 || max($shadeAcross) < $right + 2 || max($shadeAcross) > $right + 24
            || min($shadeDown) < $top - 2 || max($shadeDown) < $bottom - 3 || max($shadeDown) > $bottom + 12) {
            $faults[] = sprintf('the shadow of %d lies from %.1f, %.1f to %.1f, %.1f', $direction, min($shadeAcross), min($shadeDown), max($shadeAcross), max($shadeDown));
        }
    }

    expect($faults)->toBe([]);
})->with(VEHICLES);

it('turns each vehicle clockwise by 45 degrees from one picture to the next, from the right', function (string $vehicle) {
    $picture = objectPicture();
    $middles = array_map(function (int $direction) use ($picture, $vehicle): array {
        [$across, $down] = pointsOf($picture, objectSheet()['objects']["{$vehicle}-{$direction}"], 0.5);

        return [array_sum($across) / count($across), array_sum($down) / count($down)];
    }, range(0, 7));
    $mean = [array_sum(array_column($middles, 0)) / 8, array_sum(array_column($middles, 1)) / 8];

    foreach ($middles as $direction => [$across, $down]) {
        // A plane and a helicopter have most of themselves in front, and a boat with its sharp bow has it behind.
        $sign = $vehicle === 'boat' ? -1 : 1;
        $angle = rad2deg(atan2($sign * ($down - $mean[1]), $sign * ($across - $mean[0])));

        expect(abs(fmod($angle - 45 * $direction + 900, 360) - 180))->toBeLessThan(20, "{$vehicle}-{$direction}");
    }
})->with(VEHICLES);

it('shows three vehicles that can be told apart without colour in each direction, and that are too pale to pass for a seat', function () {
    $picture = objectPicture();
    // The lamp makes what is white a little warm, as the pawn of the second seat is.
    $strongest = 0.5 * strengthOf(objectCast($picture, 'pawn-1'));
    $faults = [];

    foreach (range(0, 7) as $direction) {
        foreach ([['plane', 'boat'], ['plane', 'helicopter'], ['boat', 'helicopter']] as [$one, $other]) {
            $faults[] = likeness($picture, "{$one}-{$direction}", "{$other}-{$direction}");
        }

        foreach (VEHICLES as $vehicle) {
            $strength = strengthOf(objectCast($picture, "{$vehicle}-{$direction}"));
            $faults[] = $strength < $strongest ? null : sprintf('%s-%d has a cast of %.3f, and may have %.3f', $vehicle, $direction, $strength, $strongest);
        }
    }

    expect(array_values(array_filter($faults)))->toBe([]);
});

it('shows four fevers that can be told apart without colour, living and cured', function () {
    $picture = objectPicture();
    $alike = [];

    foreach (OBJECT_FEVERS as $index => $fever) {
        foreach (range(0, 2) as $body) {
            $alike[] = likeness($picture, "{$fever}-{$body}", "{$fever}-cured-{$body}");

            foreach (array_slice(OBJECT_FEVERS, $index + 1) as $other) {
                foreach (range(0, 2) as $otherBody) {
                    $alike[] = likeness($picture, "{$fever}-{$body}", "{$other}-{$otherBody}");
                    $alike[] = likeness($picture, "{$fever}-cured-{$body}", "{$other}-cured-{$otherBody}");
                }
            }
        }
    }

    expect(array_values(array_filter($alike)))->toBe([]);
});

it('is not made again by a word that the script does not know', function (string $word) {
    $folder = sys_get_temp_dir().'/objects-'.bin2hex(random_bytes(4));
    mkdir($folder);
    // Nothing can start here, so that a script that takes the word does not write over the files of the game.
    $script = 'import runpy, subprocess, sys; subprocess.run = None; sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name="__main__")';
    $process = new Process(['python3', '-I', '-c', $script, dirname(__DIR__, 4).'/resources/art/four-fevers/objects.py', $word], $folder);
    $process->run();
    $written = array_diff(scandir($folder), ['.', '..']);
    (new Filesystem)->deleteDirectory($folder);

    expect($process->getErrorOutput())->toStartWith("STOP: {$word} is not known")
        ->and($process->getExitCode())->toBe(1)
        ->and($written)->toBe([]);
})->with(['--help', '--contrasts'])->skip(
    fn (): bool => (new Process(['python3', '-I', '-c', 'import numpy, PIL']))->run() !== 0,
    'Needs python3 with numpy and Pillow.',
);

it('has the drawings on one sheet in two formats, whole, within its bytes and without metadata', function (string $file, int $type, int $most) {
    $content = projectFile(OBJECT_FOLDER."/{$file}");

    expect(array_slice(getimagesizefromstring($content) ?: [], 0, 3))->toBe([4 * 480, 3 * 320, $type])
        ->and(strlen($content))->toBeLessThanOrEqual($most)
        ->and(partsOf($content))->not->toBeNull('the file is cut off')
        ->and(metadataOf($content))->toBe([]);
})->with([
    'AVIF' => ['cards.avif', IMAGETYPE_AVIF, 300_000],
    'WebP' => ['cards.webp', IMAGETYPE_WEBP, 375_000],
]);

it('has a drawing for each role and event, in the cell where the page looks for it', function () {
    $names = drawingCells();
    $sheet = imagecreatefromstring(projectFile(OBJECT_FOLDER.'/cards.webp'));
    $drawings = [];

    expect($names)->toEqualCanonicalizing(array_map(fn (Role|Event $card): string => $card->value, [...Role::cases(), ...Event::cases()]));

    foreach ($names as $name) {
        $drawings[$name] = coarseColours(imagecreatefromstring(projectFile(DRAWING_FOLDER."/{$name}.webp")), 0, 0, 1536, 1024);
    }

    foreach ($names as $index => $name) {
        $cell = coarseColours($sheet, $index % 4 * 480, intdiv($index, 4) * 320, 480, 320);
        $off = array_map(fn (array $drawing): int => array_sum(array_map(fn (int $one, int $other): int => abs($one - $other), $cell, $drawing)), $drawings);

        expect(array_search(min($off), $off, true))->toBe($name);
    }
});

it('has every source of a drawing as SOURCES.md says, in its size, on white paper and without metadata', function () {
    preg_match_all('/^- `cards\/([a-z-]+)\.webp`: `([\da-f]{64})`$/m', projectFile('resources/art/four-fevers/SOURCES.md'), $listed);
    $files = glob(dirname(__DIR__, 4).'/'.DRAWING_FOLDER.'/*');

    expect(array_map(fn (string $file): string => basename($file, '.webp'), $files))->toEqualCanonicalizing($listed[1])->toHaveCount(12);

    foreach (array_combine($listed[1], $listed[2]) as $name => $hash) {
        $content = projectFile(DRAWING_FOLDER."/{$name}.webp");
        $corner = coarseColours(imagecreatefromstring($content), 0, 0, 40, 40);
        $paper = array_map(fn (int $part): float => array_sum(array_filter($corner, fn (int $index): bool => $index % 3 === $part, ARRAY_FILTER_USE_KEY)) / 96, [0, 1, 2]);

        expect(hash('sha256', $content))->toBe($hash, $name)
            ->and(array_slice(getimagesizefromstring($content), 0, 2))->toBe([1536, 1024])
            ->and(metadataOf($content))->toBe([])
            ->and(max(array_map(fn (float $has, int $wants): float => abs($has - $wants), $paper, [252, 252, 250])))->toBeLessThan(2, $name);
    }
});
