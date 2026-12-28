<?php

namespace App\Games\FourFevers\Map;

use InvalidArgumentException;
use JsonException;
use TypeError;
use ValueError;

final readonly class CityMap
{
    /**
     * @param  array<string, City>  $cities
     * @param  list<Link>  $links
     */
    private function __construct(
        public array $cities,
        public array $links,
    ) {}

    /**
     * @throws InvalidArgumentException
     */
    public static function fromFile(string $path): self
    {
        $json = is_file($path) ? file_get_contents($path) : false;

        if ($json === false) {
            throw new InvalidArgumentException("The map file {$path} cannot be read.");
        }

        try {
            return self::fromArray(json_decode($json, true, flags: JSON_THROW_ON_ERROR));
        } catch (JsonException|TypeError|ValueError $exception) {
            throw new InvalidArgumentException("The map file {$path} is not a valid map.", previous: $exception);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     *
     * @throws InvalidArgumentException|TypeError|ValueError
     */
    public static function fromArray(array $data): self
    {
        $cities = [];

        foreach ($data['cities'] as $city) {
            if (isset($cities[$city['id']])) {
                throw new InvalidArgumentException("Duplicate city ID \"{$city['id']}\".");
            }

            $cities[$city['id']] = new City(
                $city['id'],
                $city['name'],
                Region::from($city['region']),
                $city['population'],
                $city['x'],
                $city['y'],
                $city['labels'],
                $city['swedishLabels'] ?? [],
            );
        }

        $links = [];

        foreach ($data['links'] as $link) {
            foreach ([$link['from'], $link['to']] as $cityId) {
                if (! isset($cities[$cityId])) {
                    throw new InvalidArgumentException("The link \"{$link['from']} {$link['to']}\" has the unknown city \"{$cityId}\".");
                }
            }

            $links[] = new Link(
                $link['from'],
                $link['to'],
                LinkKind::from($link['kind']),
                $link['curve'] ?? null,
                $link['edges'] ?? null,
            );
        }

        return new self($cities, $links);
    }

    public function city(string $id): City
    {
        return $this->cities[$id] ?? throw new InvalidArgumentException("Unknown city \"{$id}\".");
    }

    /**
     * @return list<string>
     */
    public function citiesExcept(string ...$ids): array
    {
        return array_values(array_diff(array_keys($this->cities), $ids));
    }

    /**
     * @return list<Link>
     */
    public function linksOf(string $id): array
    {
        $this->city($id);

        return array_values(array_filter($this->links, fn (Link $link) => $link->from === $id || $link->to === $id));
    }

    /**
     * @return list<string>
     */
    public function neighboursOf(string $id): array
    {
        return array_map(fn (Link $link) => $link->otherEnd($id), $this->linksOf($id));
    }

    /**
     * Get the number of links on the shortest way to every city that can be reached, the city itself included.
     *
     * @return array<string, int>
     */
    public function distancesFrom(string $id): array
    {
        $distances = [$this->city($id)->id => 0];
        $neighbours = [];

        // linksOf() goes through every link, which is slow to do for each city.
        foreach ($this->links as $link) {
            $neighbours[$link->from][] = $link->to;
            $neighbours[$link->to][] = $link->from;
        }

        for ($queue = [$id]; $queue !== [];) {
            $cityId = array_shift($queue);

            foreach ($neighbours[$cityId] ?? [] as $neighbour) {
                if (! isset($distances[$neighbour])) {
                    $distances[$neighbour] = $distances[$cityId] + 1;
                    $queue[] = $neighbour;
                }
            }
        }

        return $distances;
    }
}
