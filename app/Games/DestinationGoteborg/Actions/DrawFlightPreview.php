<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Games\GameRegistry;
use App\Models\SharedFlight;
use GdImage;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

/**
 * @phpstan-type Box array{west: float, south: float, east: float, north: float}
 */
final readonly class DrawFlightPreview
{
    public const int WIDTH = 1200;

    public const int HEIGHT = 630;

    /** The top-down dusk city (.webp) and the box it shows (.json), written together by map:stills --preview. */
    public const string BASE = 'maps/flight-base';

    /** The values of the --color-type-* tokens in resources/css/app.css, by route type; 'any' is a grey route. */
    private const array COLOURS = [
        '1' => 0xE6BF26,
        '2' => 0xF28026,
        '3' => 0x408CFF,
        '4' => 0x33B359,
        '5' => 0xF25959,
        '8' => 0xB380FF,
        'ferry' => 0x26BFD9,
        'bike' => 0xFF80BF,
        'any' => 0x8C99A6,
    ];

    /** --color-game-navy. */
    private const int NAVY = 0x0D1A33;

    private const int WHITE = 0xFFFFFF;

    /** Pixels wide and GD alpha (0 opaque, 127 clear) of each stroke, from the outer glow to the line. */
    private const array STROKES = [[26, 108], [14, 84], [5, 0]];

    /** GD alpha of the navy (--color-game-navy) laid over the city, so the lit roads of dusk do not drown the route. */
    private const int DIM = 64;

    /** GD antialiases only lines 1 px wide, so the route is drawn this many times larger and scaled down. */
    private const int SCALE = 3;

    private const int MAX_BYTES = 200_000;

    public function __construct(private PlanFlight $planFlight, private GameRegistry $games) {}

    /**
     * Draw the flight's route on the city and keep it on the public disk. Nothing is drawn for a flight that has no plan
     * or whose routes the geometry does not have; its page then shows the still of the city. Nor while guests may not see
     * the game, since the web server gives the picture to anyone.
     */
    public function handle(SharedFlight $flight): void
    {
        if (! $this->games->isVisibleTo($flight->seat->game->board_game_key, null)) {
            return;
        }

        $plan = $this->planFlight->handle($flight->seat);
        $geometry = json_decode((string) file_get_contents(resource_path('maps/goteborg-geometry.json')), true, flags: JSON_THROW_ON_ERROR);

        if ($plan === null || $plan['routes'] === [] || $geometry['version'] !== $plan['mapVersion'] || array_diff(array_column($plan['routes'], 'id'), array_keys($geometry['routes'])) !== []) {
            return;
        }

        /** @var Box $box */
        $box = json_decode((string) file_get_contents(resource_path(self::BASE.'.json')), true, flags: JSON_THROW_ON_ERROR);
        $image = imagecreatefromwebp(resource_path(self::BASE.'.webp')) ?: throw new RuntimeException('GD could not read the base of the preview.');
        $lines = $this->lines($plan['routes'], $geometry['routes'], $box);

        imagealphablending($image, true);
        imagefilledrectangle($image, 0, 0, self::WIDTH - 1, self::HEIGHT - 1, $this->colour($image, self::NAVY, self::DIM));
        imagecopy($image, $this->overlay($lines), 0, 0, 0, 0, self::WIDTH, self::HEIGHT);

        Storage::disk('public')->put($flight->previewPath(), $this->encode($image));
    }

    /**
     * The pixel a coordinate falls on in an image of WIDTH x HEIGHT that shows the box in Web Mercator.
     *
     * @param  Box  $box
     * @return array{0: float, 1: float}
     */
    public static function project(array $box, float $lon, float $lat): array
    {
        $x = fn (float $lon) => ($lon + 180) / 360;
        $y = fn (float $lat) => (1 - log(tan(M_PI / 4 + deg2rad($lat) / 2)) / M_PI) / 2;

        return [
            ($x($lon) - $x($box['west'])) / ($x($box['east']) - $x($box['west'])) * self::WIDTH,
            ($y($lat) - $y($box['north'])) / ($y($box['south']) - $y($box['north'])) * self::HEIGHT,
        ];
    }

    /**
     * Each route in travel order as pixels, with its colour. A route runs from its first station to its second in the
     * geometry; it is turned when the one before it ended at its second.
     *
     * @param  non-empty-list<array{id: string, from: string, to: string, type: string|null}>  $routes
     * @param  array<string, array{coordinates: non-empty-list<array{0: float, 1: float}>}>  $geometry
     * @param  Box  $box
     * @return non-empty-list<array{colour: int, points: non-empty-list<array{0: float, 1: float}>}>
     */
    private function lines(array $routes, array $geometry, array $box): array
    {
        $at = $this->start($routes);

        return array_map(function (array $route) use (&$at, $geometry, $box) {
            $points = array_map(fn (array $point) => self::project($box, $point[0], $point[1]), $geometry[$route['id']]['coordinates']);
            $isReversed = $at !== $route['from'];
            $at = $isReversed ? $route['from'] : $route['to'];

            return ['colour' => self::COLOURS[$route['type'] ?? 'any'], 'points' => $isReversed ? array_reverse($points) : $points];
        }, $routes);
    }

    /**
     * The end of the first route that the others continue from. Two routes between the same stations allow either.
     *
     * @param  list<array{id: string, from: string, to: string, type: string|null}>  $routes
     */
    private function start(array $routes): string
    {
        foreach ([$routes[0]['from'], $routes[0]['to']] as $start) {
            $at = $start;

            foreach ($routes as $route) {
                if ($at !== $route['from'] && $at !== $route['to']) {
                    continue 2;
                }

                $at = $at === $route['from'] ? $route['to'] : $route['from'];
            }

            return $start;
        }

        return $routes[0]['from'];
    }

    /**
     * The glow, the line and a dot at each end, on a clear image of WIDTH x HEIGHT. Each stroke replaces what is under
     * it rather than blending, so the glow keeps one strength where segments overlap.
     *
     * @param  non-empty-list<array{colour: int, points: non-empty-list<array{0: float, 1: float}>}>  $lines
     */
    private function overlay(array $lines): GdImage
    {
        $large = $this->clear(self::WIDTH * self::SCALE, self::HEIGHT * self::SCALE);

        foreach (self::STROKES as [$width, $alpha]) {
            foreach ($lines as $line) {
                $this->stroke($large, $line['points'], $width * self::SCALE, $this->colour($large, $line['colour'], $alpha));
            }
        }

        $last = $lines[array_key_last($lines)];
        $ends = [[$lines[0]['points'][0], $lines[0]['colour']], [$last['points'][array_key_last($last['points'])], $last['colour']]];

        foreach ($ends as [[$x, $y], $colour]) {
            imagefilledellipse($large, (int) round($x * self::SCALE), (int) round($y * self::SCALE), 18 * self::SCALE, 18 * self::SCALE, $this->colour($large, $colour, 0));
            imagefilledellipse($large, (int) round($x * self::SCALE), (int) round($y * self::SCALE), 9 * self::SCALE, 9 * self::SCALE, $this->colour($large, self::WHITE, 0));
        }

        $small = $this->clear(self::WIDTH, self::HEIGHT);
        imagecopyresampled($small, $large, 0, 0, 0, 0, self::WIDTH, self::HEIGHT, self::WIDTH * self::SCALE, self::HEIGHT * self::SCALE);

        return $small;
    }

    /**
     * A line through the points as quads with round joins and ends.
     *
     * @param  list<array{0: float, 1: float}>  $points
     */
    private function stroke(GdImage $image, array $points, int $width, int $colour): void
    {
        $scaled = array_map(fn (array $point) => [$point[0] * self::SCALE, $point[1] * self::SCALE], $points);

        foreach ($scaled as $index => [$x, $y]) {
            imagefilledellipse($image, (int) round($x), (int) round($y), $width, $width, $colour);

            if ($index === 0) {
                continue;
            }

            [$fromX, $fromY] = $scaled[$index - 1];
            $length = hypot($x - $fromX, $y - $fromY);

            if ($length < 0.5) {
                continue;
            }

            [$normalX, $normalY] = [($fromY - $y) / $length * $width / 2, ($x - $fromX) / $length * $width / 2];
            imagefilledpolygon($image, array_map(fn (float $value) => (int) round($value), [
                $fromX + $normalX, $fromY + $normalY, $x + $normalX, $y + $normalY,
                $x - $normalX, $y - $normalY, $fromX - $normalX, $fromY - $normalY,
            ]), $colour);
        }
    }

    /**
     * @param  positive-int  $width
     * @param  positive-int  $height
     */
    private function clear(int $width, int $height): GdImage
    {
        $image = imagecreatetruecolor($width, $height) ?: throw new RuntimeException('GD could not make an image.');
        imagealphablending($image, false);
        imagesavealpha($image, true);
        imagefill($image, 0, 0, $this->colour($image, 0, 127));

        return $image;
    }

    /**
     * @param  int<0, 127>  $alpha
     */
    private function colour(GdImage $image, int $rgb, int $alpha): int
    {
        return imagecolorallocatealpha($image, ($rgb >> 16) & 0xFF, ($rgb >> 8) & 0xFF, $rgb & 0xFF, $alpha) ?: throw new RuntimeException('GD could not allocate a colour.');
    }

    /** The best quality within MAX_BYTES, coarser steps first. */
    private function encode(GdImage $image): string
    {
        foreach (range(85, 25, 10) as $quality) {
            ob_start();
            imagewebp($image, null, $quality);
            $bytes = (string) ob_get_clean();

            if ($bytes !== '' && strlen($bytes) <= self::MAX_BYTES) {
                return $bytes;
            }
        }

        throw new RuntimeException('No quality fits the preview within '.self::MAX_BYTES.' bytes.');
    }
}
