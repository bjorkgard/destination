<?php

use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\Link;
use Illuminate\Support\Str;

/**
 * The lines of one section of a document of the game, as the trimmed cells of each.
 *
 * @return list<list<string>>
 */
function fourFeversSection(string $document, string $start, string $end): array
{
    $text = file_get_contents(__DIR__."/../../../../app/Games/FourFevers/docs/{$document}.md");
    $section = Str::between($text, "\n{$start}", "\n{$end}");

    return array_map(
        fn (string $line) => array_map(trim(...), explode('|', trim($line, "| \r"))),
        explode("\n", $section),
    );
}

/**
 * Cities with region and population, and links with their kind, from section 14 of the rules.
 *
 * @return array{array<string, array{string, string, int}>, array<string, string>}
 */
function fourFeversMapInRules(): array
{
    $cities = $links = [];

    foreach (fourFeversSection('rules', '## 14.', '## 15.') as $cells) {
        if (count($cells) === 2 && preg_match_all('/([^,()]+) \(([\d,]+)\)/u', $cells[1], $matches, PREG_SET_ORDER)) {
            foreach ($matches as [, $name, $population]) {
                $name = trim($name);
                $cities[Str::slug($name)] = [$name, Str::slug($cells[0]), (int) str_replace(',', '', $population)];
            }
        }

        if (preg_match('/^\*\*(Land|Sea) links:\*\* (.+)$/u', $cells[0], $matches)) {
            foreach (explode(', ', $matches[2]) as $link) {
                $links[implode(' ', array_map(Str::slug(...), explode('–', $link)))] = strtolower($matches[1]);
            }
        }
    }

    return [$cities, $links];
}

/**
 * Places, name places, curves and edge links from section 2 of the table design.
 *
 * @return array{places: array<string, array{int, int}>, labels: array<string, array<string, mixed>>, swedish: array<string, array<string, mixed>>, curves: array<string, list<float>>, edges: array<string, list<list<int>>>}
 */
function fourFeversMapInDesign(): array
{
    $englishNames = [
        'Aten' => 'Athens', 'Bukarest' => 'Bucharest', 'Helsingfors' => 'Helsinki', 'Prag' => 'Prague',
        'Havanna' => 'Havana', 'Addis Abeba' => 'Addis Ababa', 'Kapstaden' => 'Cape Town',
        'Muskat' => 'Muscat', 'Katmandu' => 'Kathmandu', 'Tasjkent' => 'Tashkent',
    ];
    $label = function (string $text): array {
        preg_match('/^([nesw]) (-?[\d.]+)(, two lines)?(, free)?$/', $text, $matches);

        return ['side' => $matches[1], 'push' => (float) $matches[2]]
            + (empty($matches[3]) ? [] : ['twoLines' => true])
            + (empty($matches[4]) ? [] : ['free' => true]);
    };
    $design = ['places' => [], 'labels' => [], 'swedish' => [], 'curves' => [], 'edges' => []];
    $id = fn (string $names) => implode(' ', array_map(Str::slug(...), explode(' – ', $names)));

    foreach (fourFeversSection('table-design', '## 2.', '## 3.') as $cells) {
        if (count($cells) === 7 && is_numeric($cells[1])) {
            $design['places'][Str::slug($cells[0])] = [(int) $cells[1], (int) $cells[2]];
            $design['labels'][Str::slug($cells[0])] = array_combine(['0.55', '0.60', '0.70', '0.75'], array_map($label, array_slice($cells, 3)));
        }

        if (count($cells) === 2 && is_numeric($cells[0])) {
            foreach (explode(', ', $cells[1]) as $exception) {
                preg_match('/^(.+) ([nesw] -?[\d.]+)$/u', $exception, $matches);
                $design['swedish'][Str::slug($englishNames[$matches[1]] ?? $matches[1])][$cells[0]] = $label($matches[2]);
            }
        }

        if (count($cells) === 2 && preg_match('/control point at (\d+), ([\d.]+)/', $cells[1], $matches)) {
            $design['curves'][$id($cells[0])] = [(float) $matches[1], (float) $matches[2]];
        }

        if (count($cells) === 2 && preg_match_all('/edge at (\d+), (\d+)/', $cells[1], $matches)) {
            $design['edges'][$id($cells[0])] = array_map(fn (string $x, string $y) => [(int) $x, (int) $y], $matches[1], $matches[2]);
        }
    }

    return $design;
}

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
});

it('has 48 cities, twelve in each region, with no two populations alike', function () {
    $regions = array_count_values(array_map(fn ($city) => $city->region->value, $this->map->cities));

    expect($this->map->cities)->toHaveCount(48)
        ->and($regions)->toEqual(['americas' => 12, 'europe' => 12, 'africa-and-the-gulf' => 12, 'asia-and-the-pacific' => 12])
        ->and(array_unique(array_column($this->map->cities, 'population')))->toHaveCount(48);
});

it('has links that go both ways, and none twice or from a city to itself', function () {
    $pairs = [];

    foreach ($this->map->links as $link) {
        $name = "{$link->from} {$link->to}";
        $ends = [$link->from, $link->to];
        sort($ends);
        $pairs[] = implode(' ', $ends);

        expect($link->from)->not->toBe($link->to, $name)
            ->and($this->map->neighboursOf($link->from))->toContain($link->to)
            ->and($this->map->neighboursOf($link->to))->toContain($link->from);
    }

    expect(array_keys(array_filter(array_count_values($pairs), fn (int $count) => $count > 1)))->toBe([]);
});

it('gives every city 2 to 6 links', function () {
    foreach ($this->map->cities as $city) {
        expect(count($this->map->linksOf($city->id)))->toBeBetween(2, 6, $city->id);
    }
});

it('reaches every city, also with any one link taken away', function () {
    $reachedWithout = function (?Link $removed): int {
        $reached = [array_key_first($this->map->cities)];

        for ($next = 0; $next < count($reached); $next++) {
            foreach ($this->map->linksOf($reached[$next]) as $link) {
                $neighbour = $link->otherEnd($reached[$next]);

                if ($link !== $removed && ! in_array($neighbour, $reached, true)) {
                    $reached[] = $neighbour;
                }
            }
        }

        return count($reached);
    };

    expect($reachedWithout(null))->toBe(48);

    foreach ($this->map->links as $link) {
        expect($reachedWithout($link))->toBe(48, "{$link->from} {$link->to}");
    }
});

it('has the cities, regions, populations and links of the rules', function () {
    [$cities, $links] = fourFeversMapInRules();

    expect($cities)->toHaveCount(48)
        ->and($links)->toHaveCount(90)
        ->and(array_keys($this->map->cities))->toEqualCanonicalizing(array_keys($cities));

    foreach ($this->map->cities as $id => $city) {
        expect([$city->name, $city->region->value, $city->population])->toBe($cities[$id], $id);
    }

    $mapLinks = [];

    foreach ($this->map->links as $link) {
        $mapLinks["{$link->from} {$link->to}"] = $link->kind->value;
    }

    expect(array_keys($mapLinks))->toEqualCanonicalizing(array_keys($links))
        ->and($this->map->links)->toHaveCount(90);

    foreach ($mapLinks as $name => $kind) {
        expect($kind)->toBe($links[$name], $name);
    }
});

it('has the places, curve and edge links of the table design', function () {
    $design = fourFeversMapInDesign();

    expect($design['places'])->toHaveCount(48)
        ->and($design['curves'])->toHaveCount(1)
        ->and($design['edges'])->toHaveCount(3);

    foreach ($this->map->cities as $id => $city) {
        expect([$city->x, $city->y])->toBe($design['places'][$id], $id);
    }

    $curves = $edges = [];

    foreach ($this->map->links as $link) {
        if ($link->curve !== null) {
            $curves["{$link->from} {$link->to}"] = $link->curve;
        }

        if ($link->edges !== null) {
            $edges["{$link->from} {$link->to}"] = $link->edges;
        }
    }

    expect($curves)->toEqual($design['curves'])
        ->and($edges)->toEqual($design['edges']);
});

it('has the name places of the table design, in English and Swedish', function () {
    $design = fourFeversMapInDesign();

    expect(array_sum(array_map(count(...), $design['labels'])))->toBe(192)
        ->and(array_sum(array_map(count(...), $design['swedish'])))->toBe(18);

    foreach ($this->map->cities as $id => $city) {
        expect($city->labels)->toEqual($design['labels'][$id], $id)
            ->and($city->swedishLabels)->toEqual($design['swedish'][$id] ?? [], $id);
    }
});

it('counts the links to every city along the shortest way', function () {
    $distances = $this->map->distancesFrom('goteborg');

    // Göteborg, Helsinki, Tashkent, Hanoi, Cebu, Brisbane, and no shorter way over the Atlantic.
    expect(array_intersect_key($distances, array_flip(['goteborg', 'helsinki', 'halifax', 'tashkent', 'hanoi', 'cebu', 'brisbane'])))
        ->toEqual(['goteborg' => 0, 'helsinki' => 1, 'halifax' => 2, 'tashkent' => 2, 'hanoi' => 3, 'cebu' => 4, 'brisbane' => 5])
        ->and($this->map->distancesFrom('auckland')['vancouver'])->toBe(1);
});

it('has a distance to every city from every city, the same both ways', function () {
    $distances = array_map(fn ($city) => $this->map->distancesFrom($city->id), $this->map->cities);

    foreach ($distances as $from => $others) {
        expect($others)->toHaveCount(48);

        foreach ($others as $to => $distance) {
            expect($distances[$to][$from])->toBe($distance, "{$from} {$to}");
        }
    }
});

it('rejects an ID that is not on the map', function (string $method) {
    $this->map->{$method}('atlantis');
})->with(['city', 'linksOf', 'neighboursOf', 'distancesFrom'])->throws(InvalidArgumentException::class, '"atlantis"');

it('rejects an invalid map', function (array $cities, array $links, string $message) {
    expect(fn () => CityMap::fromArray(['cities' => $cities, 'links' => $links]))
        ->toThrow(InvalidArgumentException::class, $message);
})->with(function () {
    $city = ['id' => 'porto', 'name' => 'Porto', 'region' => 'europe', 'population' => 1, 'x' => 1, 'y' => 1, 'labels' => []];

    return [
        'duplicate city ID' => [[$city, $city], [], 'Duplicate city ID "porto".'],
        'link to an unknown city' => [[$city], [['from' => 'porto', 'to' => 'atlantis', 'kind' => 'land']], 'unknown city "atlantis"'],
    ];
});

it('names the file when a region is unknown', function () {
    $path = tempnam(sys_get_temp_dir(), 'map');
    $city = ['id' => 'porto', 'name' => 'Porto', 'region' => 'atlantis', 'population' => 1, 'x' => 1, 'y' => 1, 'labels' => []];
    file_put_contents($path, json_encode(['cities' => [$city], 'links' => []]));

    try {
        expect(fn () => CityMap::fromFile($path))->toThrow(InvalidArgumentException::class, $path);
    } finally {
        unlink($path);
    }
});

it('rejects a file that is missing or is not JSON', function (string $path) {
    expect(fn () => CityMap::fromFile($path))->toThrow(InvalidArgumentException::class, $path);
})->with(['missing' => __DIR__.'/missing.json', 'not JSON' => __FILE__]);
