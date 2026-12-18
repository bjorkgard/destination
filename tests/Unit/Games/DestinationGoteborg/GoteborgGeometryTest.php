<?php

use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Station;

beforeEach(function () {
    $this->map = GameMap::fromFile(__DIR__.'/../../../../resources/maps/goteborg.json');
    $this->geometry = json_decode(file_get_contents(__DIR__.'/../../../../resources/maps/goteborg-geometry.json'), true, flags: JSON_THROW_ON_ERROR);
});

it('belongs to the same map version', function () {
    expect($this->geometry['version'])->toBe($this->map->version);
});

it('draws every playable route from its first station to its second', function () {
    /** @param array{0: float, 1: float} $point */
    $metres = function (array $point, Station $station): float {
        $latitude = deg2rad($station->lat - $point[1]);
        $longitude = deg2rad($station->lon - $point[0]) * cos(deg2rad($station->lat));

        return 6371000 * hypot($latitude, $longitude);
    };

    foreach ($this->map->playableRoutes() as $route) {
        $line = $this->geometry['routes'][$route->id] ?? null;

        expect($line)->not->toBeNull($route->id)
            ->and($line['kind'])->toBeIn(['tram', 'ferry', 'straight'], $route->id)
            ->and(count($line['coordinates']))->toBeGreaterThanOrEqual(2, $route->id)
            ->and($metres($line['coordinates'][0], $this->map->station($route->from)))->toBeLessThan(150, $route->id)
            ->and($metres($line['coordinates'][array_key_last($line['coordinates'])], $this->map->station($route->to)))->toBeLessThan(150, $route->id);
    }
});

it('keeps tram and ferry lines on the track, joined at the track point nearest each station', function () {
    $tracks = json_decode(file_get_contents(__DIR__.'/../../../Fixtures/maps/goteborg-tracks.json'), true, flags: JSON_THROW_ON_ERROR);

    /**
     * Metres from a point to the nearest track of the kind, flat-earth.
     *
     * @param  array{0: float, 1: float}  $point
     */
    $metresFromTrack = function (array $point, string $kind) use ($tracks): float {
        $nearest = INF;
        $scale = cos(deg2rad($point[1])) * 111195;

        foreach ($tracks[$kind] as $track) {
            for ($index = 1; $index < count($track); $index++) {
                [$startX, $startY] = [($track[$index - 1][0] - $point[0]) * $scale, ($track[$index - 1][1] - $point[1]) * 111195];
                [$endX, $endY] = [($track[$index][0] - $point[0]) * $scale, ($track[$index][1] - $point[1]) * 111195];

                if (min(abs($startX), abs($endX), abs($startY), abs($endY)) > $nearest && $startX * $endX > 0 && $startY * $endY > 0) {
                    continue;
                }

                $lengthSquared = ($endX - $startX) ** 2 + ($endY - $startY) ** 2;
                $along = $lengthSquared > 0 ? max(0, min(1, -($startX * ($endX - $startX) + $startY * ($endY - $startY)) / $lengthSquared)) : 0;
                $nearest = min($nearest, hypot($startX + $along * ($endX - $startX), $startY + $along * ($endY - $startY)));
            }
        }

        return $nearest;
    };

    foreach ($this->geometry['routes'] as $id => $line) {
        if ($line['kind'] === 'straight') {
            continue;
        }

        $points = $line['coordinates'];
        $last = count($points) - 1;

        for ($index = 1; $index < $last; $index++) {
            expect($metresFromTrack($points[$index], $line['kind']))->toBeLessThan(15, "{$id} point {$index}");
        }

        foreach ([[0, 1], [$last, $last - 1]] as [$station, $join]) {
            $joinMetres = hypot(($points[$join][0] - $points[$station][0]) * cos(deg2rad($points[$station][1])) * 111195, ($points[$join][1] - $points[$station][1]) * 111195);

            expect($joinMetres)->toBeLessThan($metresFromTrack($points[$station], $line['kind']) + 15, "{$id} join at point {$station}");
        }
    }
});

it('places the landmarks the camera flies past', function () {
    expect(array_keys($this->geometry['landmarks']))->toEqualCanonicalizing(['alvsborgsbron', 'lappstiftet', 'masthuggskyrkan', 'feskekorka']);

    foreach ($this->geometry['landmarks'] as $id => $landmark) {
        expect($landmark['lon'])->toBeBetween(11.70, 12.20, $id)
            ->and($landmark['lat'])->toBeBetween(57.55, 57.85, $id)
            ->and($landmark['source'])->toStartWith('https://www.openstreetmap.org/', $id);
    }
});
