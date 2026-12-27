<?php

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
    $this->engine = new Engine($this->map);
    $this->matches = fn (int $seats, Difficulty $difficulty = Difficulty::Standard): array => array_map(
        fn (int $seed) => $this->engine->start($seats, $difficulty, "seed-{$seed}")->state,
        range(1, 30),
    );
});

test('R2.1 R2.2 R2.3 a match has a player card and an infection card for each of the 48 cities, 5 events and 6 Epidemic cards', function () {
    $state = $this->engine->start(3, Difficulty::Heroic, 'alpha')->state;

    $playerCards = [...$state->playerDeck, ...$state->playerDiscard, ...array_merge(...array_column($state->seats, 'cards'))];
    $infectionCards = [...$state->infectionDeck, ...$state->infectionDiscard];

    expect($playerCards)->toHaveCount(59)->toEqualCanonicalizing([
        ...array_keys($this->map->cities),
        'airlift', 'forecast', 'government-grant', 'one-quiet-night', 'resilient-population',
        ...array_fill(0, 6, 'epidemic'),
    ]);
    expect($infectionCards)->toHaveCount(48)->toEqualCanonicalizing(array_keys($this->map->cities));
});

test('R2.4 a match has 24 pieces of each fever and 6 research stations, with those on the board', function () {
    $state = $this->engine->start(2, Difficulty::Standard, 'alpha')->state;

    $left = ['ember' => 24, 'glass' => 24, 'moss' => 24, 'static' => 24];

    foreach ([3, 3, 3, 2, 2, 2, 1, 1, 1] as $index => $pieces) {
        $region = $this->map->city($state->infectionDiscard[$index])->region;
        $left[$state->fevers[$region->value]->value] -= $pieces;
    }

    foreach ($left as $fever => $pieces) {
        expect($state->piecesLeft(Fever::from($fever)))->toBe($pieces, $fever);
    }

    expect(array_sum(array_map(array_sum(...), $state->pieces)))->toBe(18)
        ->and($state->stations)->toHaveCount(1)
        ->and($state->stationsLeft())->toBe(5);
});

test('R2.5 R3.5 each of two to four players gets a role of their own', function (int $seats) {
    foreach (($this->matches)($seats) as $state) {
        $roles = array_map(fn (SeatState $seat) => $seat->role->value, $state->seats);

        expect($roles)->toHaveCount($seats)
            ->and(array_unique($roles))->toHaveCount($seats);
    }
})->with([2, 3, 4]);

test('R2.5 R3.5 all seven roles can be dealt', function () {
    $roles = array_merge(...array_map(
        fn (GameState $state) => array_map(fn (SeatState $seat) => $seat->role->value, $state->seats),
        ($this->matches)(4),
    ));

    expect(array_values(array_unique($roles)))->toEqualCanonicalizing([
        'contingency-planner', 'dispatcher', 'medic', 'operations-expert', 'quarantine-specialist', 'researcher', 'scientist',
    ]);
});

test('R2.5 a match without two to four players is refused', function (int $seats) {
    $this->engine->start($seats, Difficulty::Standard, 'alpha');
})->with([1, 5])->throws(InvalidArgumentException::class, '2 to 4 seats');

test('R3.1 each region has a fever of its own', function () {
    $fevers = $this->engine->start(2, Difficulty::Standard, 'alpha')->state->fevers;

    expect(array_keys($fevers))->toEqualCanonicalizing(['americas', 'europe', 'africa-and-the-gulf', 'asia-and-the-pacific'])
        ->and(array_column($fevers, 'value'))->toEqualCanonicalizing(['ember', 'glass', 'moss', 'static']);
});

test('R3.2 all pawns and the first research station are in Göteborg', function () {
    $state = $this->engine->start(4, Difficulty::Standard, 'alpha')->state;

    expect($state->stations)->toBe(['goteborg'])
        ->and(array_column($state->seats, 'cityId'))->toBe(['goteborg', 'goteborg', 'goteborg', 'goteborg']);
});

test('R3.3 the outbreak track is at 0 and the infection rate on its first step', function () {
    $state = $this->engine->start(2, Difficulty::Standard, 'alpha')->state;

    expect($state->outbreaks)->toBe(0)
        ->and($state->infectionStep)->toBe(1);
});

test('R3.4 the nine turned cards get 3, 3, 3, 2, 2, 2, 1, 1 and 1 pieces of the fever of their region, and no other city has any', function () {
    $state = $this->engine->start(2, Difficulty::Standard, 'alpha')->state;

    $expected = [];

    foreach ([3, 3, 3, 2, 2, 2, 1, 1, 1] as $index => $pieces) {
        $cityId = $state->infectionDiscard[$index];
        $expected[$cityId] = [$state->fevers[$this->map->city($cityId)->region->value]->value => $pieces];
    }

    expect($state->infectionDiscard)->toHaveCount(9)
        ->and($state->infectionDeck)->toHaveCount(39)
        ->and($state->pieces)->toBe($expected);
});

test('R3.6 the players get 4, 3 or 2 cards each, and never an Epidemic card', function (int $seats, int $cards) {
    foreach (($this->matches)($seats) as $state) {
        foreach ($state->seats as $seat) {
            expect($seat->cards)->toHaveCount($cards)->not->toContain('epidemic');
        }
    }
})->with([[2, 4], [3, 3], [4, 2]]);

test('R3.7 each pile has one Epidemic card, and the smaller piles are at the bottom', function (int $seats, Difficulty $difficulty, array $piles) {
    foreach (($this->matches)($seats, $difficulty) as $state) {
        $deck = $state->playerDeck;

        foreach ($piles as $size) {
            $pile = array_splice($deck, 0, $size + 1);

            expect($pile)->toHaveCount($size + 1)
                ->and(array_keys($pile, 'epidemic', true))->toHaveCount(1);
        }

        // Fevers, infection deck, roles, player cards, and one shuffle for each pile.
        expect($deck)->toBe([])
            ->and($state->shuffleCount)->toBe(4 + count($piles));
    }
})->with([
    'two players, introductory' => [2, Difficulty::Introductory, [12, 11, 11, 11]],
    'two players, standard' => [2, Difficulty::Standard, [9, 9, 9, 9, 9]],
    'two players, heroic' => [2, Difficulty::Heroic, [8, 8, 8, 7, 7, 7]],
    'three players, introductory' => [3, Difficulty::Introductory, [11, 11, 11, 11]],
    'three players, standard' => [3, Difficulty::Standard, [9, 9, 9, 9, 8]],
    'three players, heroic' => [3, Difficulty::Heroic, [8, 8, 7, 7, 7, 7]],
    'four players, introductory' => [4, Difficulty::Introductory, [12, 11, 11, 11]],
    'four players, standard' => [4, Difficulty::Standard, [9, 9, 9, 9, 9]],
    'four players, heroic' => [4, Difficulty::Heroic, [8, 8, 8, 7, 7, 7]],
]);

test('R3.7 the place of the Epidemic card varies between matches and between piles', function () {
    // Two players and standard difficulty give piles of 9 cards and an Epidemic card.
    $places = array_map(
        fn (GameState $state) => array_map(fn (array $pile) => array_search('epidemic', $pile, true), array_chunk($state->playerDeck, 10)),
        ($this->matches)(2),
    );

    expect(array_unique(array_column($places, 0)))->not->toHaveCount(1)
        ->and(array_filter($places, fn (array $placesInMatch) => count(array_unique($placesInMatch)) > 1))->not->toBe([]);
});

test('R3.8 the player with the largest population in hand starts', function (int $seats) {
    $starters = [];

    foreach (($this->matches)($seats) as $state) {
        $owners = [];

        foreach ($state->seats as $seat => $seatState) {
            foreach (array_intersect($seatState->cards, array_keys($this->map->cities)) as $cityId) {
                $owners[$this->map->city($cityId)->population] = $seat;
            }
        }

        krsort($owners);

        expect($state->activeSeat)->toBe(reset($owners));

        $starters[] = $state->activeSeat;
    }

    expect(array_unique($starters))->toHaveCount($seats);
})->with([2, 3, 4]);

test('R3.1 R3.4 R3.5 R3.6 R3.7 the same seed gives the same match, and other seeds vary each part of it', function () {
    $states = ($this->matches)(3);
    $parts = [
        'fevers' => fn (GameState $state) => $state->fevers,
        'infection deck' => fn (GameState $state) => [...$state->infectionDiscard, ...$state->infectionDeck],
        'roles' => fn (GameState $state) => array_column($state->seats, 'role'),
        'hands' => fn (GameState $state) => array_column($state->seats, 'cards'),
    ];

    expect(($this->matches)(3))->toEqual($states);

    foreach ($parts as $name => $part) {
        expect(array_unique(array_map(fn (GameState $state) => json_encode($part($state)), $states)))->not->toHaveCount(1, $name);
    }
});

test('R4.3 the start of the match tells everyone the roles, the hands, the fevers, the infected cities and who starts', function () {
    $transition = $this->engine->start(2, Difficulty::Standard, 'alpha');
    $state = $transition->state;

    expect($transition->events)->toHaveCount(1)
        ->and($transition->events[0]->type)->toBe('game_started')
        ->and($transition->events[0]->data)->toBe([
            'roles' => [$state->seats[0]->role->value, $state->seats[1]->role->value],
            'hands' => [$state->seats[0]->cards, $state->seats[1]->cards],
            'fevers' => array_map(fn (Fever $fever) => $fever->value, $state->fevers),
            'infected' => array_map(
                fn (string $cityId, int $pieces) => ['cityId' => $cityId, 'pieces' => $pieces],
                $state->infectionDiscard,
                [3, 3, 3, 2, 2, 2, 1, 1, 1],
            ),
            'startingSeat' => $state->activeSeat,
        ]);
});
