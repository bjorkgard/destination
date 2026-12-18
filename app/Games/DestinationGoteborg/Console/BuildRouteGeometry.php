<?php

namespace App\Games\DestinationGoteborg\Console;

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\VehicleType;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use SplPriorityQueue;

#[Signature('map:routes
    {--fresh : Download the OpenStreetMap data again}')]
#[Description('Draw every route of the Göteborg map along the real tram tracks and ferry lines')]
class BuildRouteGeometry extends Command
{
    private const array OVERPASS = [
        'https://overpass-api.de/api/interpreter',
        'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
        'https://overpass.kumi.systems/api/interpreter',
    ];

    /** Tram tracks and ferry lines inside the map's bounds, then the landmarks by OpenStreetMap way. */
    private const string QUERY = '[out:json][timeout:180];'
        .'(way["railway"="tram"](57.55,11.70,57.85,12.20);way["route"="ferry"](57.55,11.70,57.85,12.20););out body geom;'
        .'way(id:387711139,175648796,28562919,41530300);out center tags;';

    /** OpenStreetMap ways of the landmarks the camera flies past. */
    private const array LANDMARKS = [
        'alvsborgsbron' => 387711139,
        'lappstiftet' => 175648796,
        'masthuggskyrkan' => 28562919,
        'feskekorka' => 41530300,
    ];

    /** How far a station may be from the track or ferry lane its route follows, like Klippan's stop 240 m from its tracks. */
    private const int JOIN_METRES = 300;

    /** Ferry lanes that end at the same pier often do not share a point, so lane ends this close to another lane are joined to it. */
    private const int PIER_METRES = 60;

    /** A line more than this many times the straight distance goes somewhere else, so the route gets a straight line instead. */
    private const float MAX_DETOUR = 1.85;

    private const int SIMPLIFY_METRES = 5;

    /** The tests check the lines against the tracks, simplified this little, since the OpenStreetMap download is not committed. */
    private const int TRACK_FIXTURE_METRES = 1;

    public function handle(GameMap $map): int
    {
        $raw = storage_path('app/map-build/raw/overpass.json');
        $target = resource_path('maps/goteborg-geometry.json');

        if (! File::exists($raw) || $this->option('fresh')) {
            File::ensureDirectoryExists(dirname($raw));
            File::put($raw, $this->download());
        }

        $elements = json_decode(File::get($raw), true, flags: JSON_THROW_ON_ERROR)['elements'];
        $this->components->info("Read {$raw} (".count($elements).' OpenStreetMap elements).');

        $ways = [
            'tram' => array_values(array_filter($elements, fn (array $element) => ($element['tags']['railway'] ?? null) === 'tram')),
            'ferry' => array_values(array_filter($elements, fn (array $element) => ($element['tags']['route'] ?? null) === 'ferry')),
        ];
        $networks = ['tram' => $this->network($ways['tram'], false), 'ferry' => $this->network($ways['ferry'], true)];

        $routes = [];
        $rows = [];

        foreach ($map->playableRoutes() as $route) {
            $from = $map->station($route->from);
            $to = $map->station($route->to);
            $line = null;

            foreach ($this->kinds($route) as $kind) {
                $track = $this->path($networks[$kind], [$from->lon, $from->lat], [$to->lon, $to->lat]);

                if ($track !== null) {
                    $routes[$route->id] = ['kind' => $kind, 'coordinates' => [[$from->lon, $from->lat], ...$this->simplify($track, self::SIMPLIFY_METRES), [$to->lon, $to->lat]]];

                    break;
                }
            }

            $routes[$route->id] ??= ['kind' => 'straight', 'coordinates' => [[$from->lon, $from->lat], [$to->lon, $to->lat]]];
            $rows[] = [$route->id, $route->type->value ?? 'grey', $routes[$route->id]['kind'], count($routes[$route->id]['coordinates'])];
        }

        $landmarks = [];

        foreach (self::LANDMARKS as $id => $way) {
            $element = array_find($elements, fn (array $element) => $element['type'] === 'way' && $element['id'] === $way)
                ?? throw new RuntimeException("Landmark {$id} (way {$way}) is not in the OpenStreetMap data.");

            $landmarks[$id] = [
                'name' => $element['tags']['name'],
                'lon' => round($element['center']['lon'], 6),
                'lat' => round($element['center']['lat'], 6),
                'source' => "https://www.openstreetmap.org/way/{$way}",
            ];
        }

        File::put($target, json_encode([
            'version' => $map->version,
            'attribution' => '© OpenStreetMap contributors, ODbL',
            'routes' => $routes,
            'landmarks' => $landmarks,
        ], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)."\n");

        $fixture = base_path('tests/Fixtures/maps/goteborg-tracks.json');
        File::put($fixture, json_encode(array_map(fn (array $kindWays) => array_map(
            fn (array $way) => $this->simplify(array_values(array_map(fn (array $point) => [$point['lon'], $point['lat']], $way['geometry'])), self::TRACK_FIXTURE_METRES),
            $kindWays,
        ), $ways), JSON_THROW_ON_ERROR)."\n");

        $this->table(['Route', 'Type', 'Line', 'Points'], $rows);
        $this->components->info("Wrote {$target} (".sprintf('%.1f KB', File::size($target) / 1000).').');
        $this->components->info("Wrote {$fixture} (".sprintf('%.1f KB', File::size($fixture) / 1000).').');

        return self::SUCCESS;
    }

    /**
     * Ask the Overpass servers in turn until one answers with data.
     */
    private function download(): string
    {
        foreach (range(1, 3) as $round) {
            foreach (self::OVERPASS as $server) {
                $this->components->twoColumnDetail("Ask {$server}", "try {$round}");
                $response = Http::asForm()->timeout(300)->post($server, ['data' => self::QUERY]);

                if ($response->successful() && is_array($response->json('elements')) && $response->json('remark') === null) {
                    return $response->body();
                }
            }

            sleep(30 * $round);
        }

        throw new RuntimeException('No Overpass server answered. Try again later.');
    }

    /**
     * The networks a route may follow, in order.
     *
     * @return list<'tram'|'ferry'>
     */
    private function kinds(Route $route): array
    {
        return match ($route->type) {
            VehicleType::Ferry => ['ferry'],
            null, VehicleType::Bike => ['tram', 'ferry'],
            default => ['tram'],
        };
    }

    /**
     * @param  list<array<string, mixed>>  $ways
     * @return array{points: array<int, array{0: float, 1: float}>, edges: array<int, array<int, float>>}
     */
    private function network(array $ways, bool $joinLaneEnds): array
    {
        $points = [];
        $edges = [];
        $waysOfPoint = [];

        foreach ($ways as $wayIndex => $way) {
            foreach ($way['nodes'] as $index => $node) {
                $points[$node] = [$way['geometry'][$index]['lon'], $way['geometry'][$index]['lat']];
                $waysOfPoint[$node][$wayIndex] = true;

                if ($index > 0) {
                    $previous = $way['nodes'][$index - 1];
                    $edges[$node][$previous] = $edges[$previous][$node] = $this->metres($points[$node], $points[$previous]);
                }
            }
        }

        if ($joinLaneEnds) {
            foreach ($ways as $wayIndex => $way) {
                foreach ([$way['nodes'][0], $way['nodes'][array_key_last($way['nodes'])]] as $end) {
                    $nearest = null;
                    $nearestMetres = self::PIER_METRES;

                    foreach ($points as $node => $point) {
                        $metres = $this->metres($points[$end], $point);

                        if ($metres < $nearestMetres && ! isset($waysOfPoint[$node][$wayIndex])) {
                            $nearest = $node;
                            $nearestMetres = $metres;
                        }
                    }

                    if ($nearest !== null) {
                        $edges[$end][$nearest] = $edges[$nearest][$end] = $nearestMetres;
                    }
                }
            }
        }

        return ['points' => $points, 'edges' => $edges];
    }

    /**
     * The track from the track point nearest one station to the track point nearest the other.
     *
     * @param  array{points: array<int, array{0: float, 1: float}>, edges: array<int, array<int, float>>}  $network
     * @param  array{0: float, 1: float}  $from
     * @param  array{0: float, 1: float}  $to
     * @return list<array{0: float, 1: float}>|null
     */
    private function path(array $network, array $from, array $to): ?array
    {
        $start = $this->join($network, $from);
        $end = $this->join($network, $to);

        if ($start === null || $end === null) {
            return null;
        }

        // The joins become two extra points, -1 and -2, on the track pieces they lie on.
        ['points' => $points, 'edges' => $edges] = $network;

        foreach ([-1 => $start, -2 => $end] as $join => [$first, $second, $point]) {
            $points[$join] = $point;
            $edges[$join][$first] = $edges[$first][$join] = $this->metres($point, $points[$first]);
            $edges[$join][$second] = $edges[$second][$join] = $this->metres($point, $points[$second]);
        }

        if ([$start[0], $start[1]] === [$end[0], $end[1]]) {
            $edges[-1][-2] = $edges[-2][-1] = $this->metres($start[2], $end[2]);
        }

        $distances = [-1 => 0.0];
        $previous = [];
        $queue = new SplPriorityQueue;
        $queue->setExtractFlags(SplPriorityQueue::EXTR_BOTH);
        $queue->insert(-1, 0.0);

        while (! $queue->isEmpty()) {
            ['data' => $node, 'priority' => $priority] = $queue->extract();

            if ($node === -2) {
                break;
            }

            if (-$priority > $distances[$node]) {
                continue;
            }

            foreach ($edges[$node] ?? [] as $next => $metres) {
                $distance = $distances[$node] + $metres;

                if ($distance < ($distances[$next] ?? INF)) {
                    $distances[$next] = $distance;
                    $previous[$next] = $node;
                    $queue->insert($next, -$distance);
                }
            }
        }

        $length = $this->metres($from, $start[2]) + ($distances[-2] ?? INF) + $this->metres($end[2], $to);

        if ($length > self::MAX_DETOUR * $this->metres($from, $to)) {
            return null;
        }

        $track = [$points[-2]];

        for ($node = -2; isset($previous[$node]); $node = $previous[$node]) {
            $track[] = $points[$previous[$node]];
        }

        return array_reverse($track);
    }

    /**
     * The track point nearest a station, if it is close enough, with the two points of the track piece it lies on.
     *
     * @param  array{points: array<int, array{0: float, 1: float}>, edges: array<int, array<int, float>>}  $network
     * @param  array{0: float, 1: float}  $station
     * @return array{0: int, 1: int, 2: array{0: float, 1: float}}|null
     */
    private function join(array $network, array $station): ?array
    {
        $nearest = null;
        $nearestMetres = self::JOIN_METRES;

        foreach ($network['edges'] as $first => $neighbours) {
            foreach (array_keys($neighbours) as $second) {
                if ($first > $second) {
                    continue;
                }

                $point = $this->closestOnSegment($station, $network['points'][$first], $network['points'][$second]);
                $metres = $this->metres($station, $point);

                if ($metres < $nearestMetres) {
                    $nearest = [$first, $second, $point];
                    $nearestMetres = $metres;
                }
            }
        }

        return $nearest;
    }

    /**
     * Drop points closer than a few metres to the line through their neighbours (Douglas-Peucker), and round to about a metre.
     *
     * @param  list<array{0: float, 1: float}>  $line
     * @return list<array{0: float, 1: float}>
     */
    private function simplify(array $line, int $tolerance): array
    {
        $keep = [0 => true, array_key_last($line) => true];
        $stack = [[0, array_key_last($line)]];

        while ($stack !== []) {
            [$first, $last] = array_pop($stack);
            $farthest = null;
            $farthestMetres = $tolerance;

            for ($index = $first + 1; $index < $last; $index++) {
                $metres = $this->metres($line[$index], $this->closestOnSegment($line[$index], $line[$first], $line[$last]));

                if ($metres > $farthestMetres) {
                    $farthest = $index;
                    $farthestMetres = $metres;
                }
            }

            if ($farthest !== null) {
                $keep[$farthest] = true;
                $stack[] = [$first, $farthest];
                $stack[] = [$farthest, $last];
            }
        }

        return array_map(fn (array $point) => [round($point[0], 5), round($point[1], 5)], array_values(array_intersect_key($line, $keep)));
    }

    /**
     * @param  array{0: float, 1: float}  $point
     * @param  array{0: float, 1: float}  $start
     * @param  array{0: float, 1: float}  $end
     * @return array{0: float, 1: float}
     */
    private function closestOnSegment(array $point, array $start, array $end): array
    {
        [$x, $y] = $this->local($point, $start);
        [$endX, $endY] = $this->local($end, $start);
        $lengthSquared = $endX ** 2 + $endY ** 2;
        $along = $lengthSquared > 0 ? max(0, min(1, ($x * $endX + $y * $endY) / $lengthSquared)) : 0;

        return [$start[0] + $along * ($end[0] - $start[0]), $start[1] + $along * ($end[1] - $start[1])];
    }

    /**
     * @param  array{0: float, 1: float}  $from
     * @param  array{0: float, 1: float}  $to
     */
    private function metres(array $from, array $to): float
    {
        return hypot(...$this->local($to, $from));
    }

    /**
     * Metres east and north of an origin, flat-earth, which is close enough within the map.
     *
     * @param  array{0: float, 1: float}  $point
     * @param  array{0: float, 1: float}  $origin
     * @return array{0: float, 1: float}
     */
    private function local(array $point, array $origin): array
    {
        return [
            deg2rad($point[0] - $origin[0]) * cos(deg2rad($origin[1])) * 6371000,
            deg2rad($point[1] - $origin[1]) * 6371000,
        ];
    }
}
