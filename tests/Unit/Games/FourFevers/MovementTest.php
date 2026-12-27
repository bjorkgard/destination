<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\State\GameState;
use Random\Engine\Mt19937;
use Random\Randomizer;

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
    $this->engine = new Engine($this->map);

    // A match with three players, where seat 0 has the turn.
    $this->position = fn (string $cityId = 'goteborg', array $cards = [], array $stations = ['goteborg']): GameState => $this->engine
        ->start(3, Difficulty::Standard, 'alpha')->state
        ->with(activeSeat: 0, stations: $stations)
        ->withSeat(0, cityId: $cityId, cards: $cards);

    // A match from its start to its end, or 2,000 actions, where any seat that may act takes a random legal action. A number always gives the same match.
    $this->randomMatch = function (int $number): array {
        $random = new Randomizer(new Mt19937($number));
        $transitions = [$this->engine->start(2 + $number % 3, Difficulty::cases()[$number % 3], "the secret seed {$number}")];

        while (array_last($transitions)->state->loss === null && count($transitions) <= 2000) {
            $state = array_last($transitions)->state;
            $choices = [];

            foreach (array_keys($state->seats) as $seat) {
                foreach ($this->engine->legalActions($state, $seat) as $action) {
                    $choices[] = [$seat, $action];
                }
            }

            $transitions[] = $this->engine->apply($state, ...$choices[$random->getInt(0, count($choices) - 1)]);
        }

        return $transitions;
    };
});

test('R4.1 R3.8 a turn has four actions, then the draw and the infection step, and then the next seat has the turn, with the first seat after the last', function () {
    $state = ($this->position)()->with(activeSeat: 1);

    foreach ([1, 2, 0, 1] as $seat) {
        foreach ([4, 3, 2, 1] as $actionsLeft) {
            expect([$state->activeSeat, $state->actionsLeft])->toBe([$seat, $actionsLeft]);

            $drive = new Move(MoveKind::DriveOrFerry, $state->seats[$seat]->cityId === 'goteborg' ? 'rotterdam' : 'goteborg');
            $transition = $this->engine->apply($state, $seat, $drive);
            $state = $transition->state;
        }

        expect(array_column($transition->events, 'type'))->toBe(['pawn_moved'])
            ->and([$state->phase, $state->activeSeat, $state->actionsLeft])->toBe([Phase::Draw, $seat, 0]);

        while ($state->phase !== Phase::Actions) {
            $transition = $this->engine->apply($state, $seat, new GoOn);
            $state = $transition->state;
        }

        expect(array_last($transition->events))->toEqual(new GameEvent('turn_started', ['seat' => ($seat + 1) % 3]));
    }
});

test('R4.1 a seat that does not have the turn has no legal action and is refused', function (int $seat) {
    $state = ($this->position)();

    expect($this->engine->legalActions($state, $seat))->toBe([])
        ->and(fn () => $this->engine->apply($state, $seat, new Pass))->toThrow(IllegalAction::class, "seat {$seat}");
})->with(['the next seat' => 1, 'the last seat' => 2, 'a seat that is not in the match' => 3]);

test('R4.2 the same action can be taken again in a turn', function () {
    $state = ($this->position)(stations: ['goteborg', 'rotterdam']);
    $moves = [new Move(MoveKind::ShuttleFlight, 'rotterdam'), new Move(MoveKind::ShuttleFlight, 'goteborg'), new Move(MoveKind::ShuttleFlight, 'rotterdam')];

    foreach ($moves as $move) {
        $state = $this->engine->apply($state, 0, $move)->state;
    }

    expect($state->seats[0]->cityId)->toBe('rotterdam')
        ->and($state->activeSeat)->toBe(0)
        ->and($state->actionsLeft)->toBe(1);
});

test('R4.2 a player can stop before all four actions are used', function (int $used, int $left) {
    $state = ($this->position)();

    foreach (array_slice(['rotterdam', 'goteborg', 'helsinki'], 0, $used) as $cityId) {
        $state = $this->engine->apply($state, 0, new Move(MoveKind::DriveOrFerry, $cityId))->state;
    }

    $transition = $this->engine->apply($state, 0, new Pass);

    expect($transition->events)->toEqual([
        new GameEvent('passed', ['seat' => 0, 'actionsLeft' => $left]),
    ]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 0, phase: Phase::Draw));
})->with(['at once' => [0, 4], 'after one' => [1, 3], 'after three' => [3, 1]]);

test('R5.1 a pawn drives or sails to a linked city without a card', function (string $from, string $to, string $link) {
    $state = ($this->position)($from, ['porto']);

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::DriveOrFerry, $to));

    expect($transition->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 0, 'from' => $from, 'to' => $to, 'kind' => 'drive-or-ferry', 'link' => $link, 'card' => null]),
    ]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 3)->withSeat(0, cityId: $to));
})->with([
    'over land' => ['goteborg', 'rotterdam', 'land'],
    'over land, the other way' => ['rotterdam', 'goteborg', 'land'],
    'over sea' => ['goteborg', 'reykjavik', 'sea'],
    'over the edge of the board' => ['anchorage', 'sapporo', 'sea'],
    'over the edge of the board, the other way' => ['auckland', 'vancouver', 'sea'],
]);

test('R5.2 a direct flight goes to the city of a card, which is discarded', function () {
    $state = ($this->position)('goteborg', ['airlift', 'perth', 'porto'])->with(playerDiscard: ['forecast']);

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::DirectFlight, 'perth'));

    expect($transition->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 0, 'from' => 'goteborg', 'to' => 'perth', 'kind' => 'direct-flight', 'link' => null, 'card' => 'perth']),
    ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: ['forecast', 'perth'])
        ->withSeat(0, cityId: 'perth', cards: ['airlift', 'porto']));
});

test('R5.3 a charter flight goes to any city, and the card of the city that is left is discarded', function () {
    $state = ($this->position)('goteborg', ['airlift', 'goteborg', 'porto'])->with(playerDiscard: ['forecast']);

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::CharterFlight, 'perth'));

    expect($transition->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 0, 'from' => 'goteborg', 'to' => 'perth', 'kind' => 'charter-flight', 'link' => null, 'card' => 'goteborg']),
    ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: ['forecast', 'goteborg'])
        ->withSeat(0, cityId: 'perth', cards: ['airlift', 'porto']));
});

test('R5.4 a shuttle flight goes between two research stations without a card', function () {
    $state = ($this->position)('perth', ['perth', 'goteborg'], ['goteborg', 'perth']);

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::ShuttleFlight, 'goteborg'));

    expect($transition->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 0, 'from' => 'perth', 'to' => 'goteborg', 'kind' => 'shuttle-flight', 'link' => null, 'card' => null]),
    ]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 3)->withSeat(0, cityId: 'goteborg'));
});

test('R5.1 R5.2 R5.3 R5.4 a move that the rules do not allow is refused', function (string $from, array $cards, array $stations, MoveKind $kind, string $to) {
    $state = ($this->position)($from, $cards, $stations);

    expect(fn () => $this->engine->apply($state, 0, new Move($kind, $to)))->toThrow(IllegalAction::class, 'seat 0');
})->with([
    'R5.1 to a city that is not linked' => ['goteborg', ['porto'], ['goteborg'], MoveKind::DriveOrFerry, 'porto'],
    'R5.1 to the own city' => ['goteborg', [], ['goteborg'], MoveKind::DriveOrFerry, 'goteborg'],
    'R5.1 to a city that does not exist' => ['goteborg', [], ['goteborg'], MoveKind::DriveOrFerry, 'atlantis'],
    'R5.2 without the card' => ['goteborg', ['porto', 'goteborg'], ['goteborg'], MoveKind::DirectFlight, 'perth'],
    'R5.2 to the own city' => ['goteborg', ['goteborg'], ['goteborg'], MoveKind::DirectFlight, 'goteborg'],
    'R5.2 with an event card' => ['goteborg', ['airlift'], ['goteborg'], MoveKind::DirectFlight, 'airlift'],
    'R5.3 without the card of the city that is left' => ['goteborg', ['perth'], ['goteborg'], MoveKind::CharterFlight, 'perth'],
    'R5.3 to the own city' => ['goteborg', ['goteborg'], ['goteborg'], MoveKind::CharterFlight, 'goteborg'],
    'R5.3 to a city that does not exist' => ['goteborg', ['goteborg'], ['goteborg'], MoveKind::CharterFlight, 'atlantis'],
    'R5.4 from a city without a station' => ['porto', [], ['goteborg', 'perth'], MoveKind::ShuttleFlight, 'perth'],
    'R5.4 to a city without a station' => ['goteborg', ['perth'], ['goteborg', 'porto'], MoveKind::ShuttleFlight, 'perth'],
    'R5.4 to the own city' => ['goteborg', [], ['goteborg', 'perth'], MoveKind::ShuttleFlight, 'goteborg'],
]);

test('R5.1 R5.2 R5.3 R5.4 all four ways to the same city are listed, and each has its own price', function () {
    $state = ($this->position)('goteborg', ['rotterdam', 'goteborg'], ['goteborg', 'rotterdam']);
    $ways = [
        [MoveKind::DriveOrFerry, 'land', null, ['rotterdam', 'goteborg']],
        [MoveKind::ShuttleFlight, null, null, ['rotterdam', 'goteborg']],
        [MoveKind::DirectFlight, null, 'rotterdam', ['goteborg']],
        [MoveKind::CharterFlight, null, 'goteborg', ['rotterdam']],
    ];

    $legal = $this->engine->legalActions($state, 0);

    expect(array_values(array_filter($legal, fn (Action $action) => $action instanceof Move && $action->cityId === 'rotterdam')))
        ->toEqual(array_map(fn (array $way) => new Move($way[0], 'rotterdam'), $ways));

    foreach ($ways as [$kind, $link, $card, $cardsLeft]) {
        $transition = $this->engine->apply($state, 0, new Move($kind, 'rotterdam'));

        expect($transition->events[0]->data)->toBe([
            'seat' => 0, 'from' => 'goteborg', 'to' => 'rotterdam', 'kind' => $kind->value, 'link' => $link, 'card' => $card,
        ]);
        expect($transition->state->seats[0]->cards)->toBe($cardsLeft)
            ->and($transition->state->playerDiscard)->toBe($card === null ? [] : [$card]);
    }
});

test('R4.2 R5.1 R5.2 R5.3 R5.4 every legal action is listed once', function () {
    $state = ($this->position)('goteborg', ['airlift', 'perth', 'goteborg'], ['goteborg', 'porto', 'accra']);

    $legal = $this->engine->legalActions($state, 0);

    $cityIds = fn (MoveKind $kind) => array_column(array_filter($legal, fn (Action $action) => $action instanceof Move && $action->kind === $kind), 'cityId');

    expect($cityIds(MoveKind::DriveOrFerry))->toEqualCanonicalizing(['rotterdam', 'reykjavik', 'helsinki'])
        ->and($cityIds(MoveKind::ShuttleFlight))->toBe(['porto', 'accra'])
        ->and($cityIds(MoveKind::DirectFlight))->toBe(['perth'])
        ->and($cityIds(MoveKind::CharterFlight))->toEqualCanonicalizing(array_values(array_diff(array_keys($this->map->cities), ['goteborg'])))
        ->and($legal)->toHaveCount(3 + 2 + 1 + 47 + 1)
        ->and(array_last($legal))->toEqual(new Pass);
});

test('R4.1 the same seed and the same actions give the same match', function () {
    expect(($this->randomMatch)(1))->toEqual(($this->randomMatch)(1));
});

test('R1.3 R1.4 R1.5 R8.3 a random match keeps every card and piece within the rules and ends with a loss', function (int $number) {
    $cities = array_keys($this->map->cities);
    $eventCards = ['airlift', 'forecast', 'government-grant', 'one-quiet-night', 'resilient-population'];
    $transitions = ($this->randomMatch)($number);
    $epidemicCards = $transitions[0]->state->difficulty->epidemicCards();

    foreach ($transitions as $transition) {
        $state = $transition->state;

        foreach ($transition->events as $event) {
            $epidemicCards -= $event->type === 'cards_drawn' ? count(array_keys($event->data['cards'], 'epidemic', true)) : 0;
        }

        expect([...$state->playerDeck, ...$state->playerDiscard, ...array_merge(...array_column($state->seats, 'cards'))])
            ->toEqualCanonicalizing([...$cities, ...$eventCards, ...array_fill(0, $epidemicCards, 'epidemic')])
            ->and([...$state->infectionDeck, ...$state->infectionDiscard])->toEqualCanonicalizing($cities)
            ->and($state->outbreaks)->toBeLessThanOrEqual(8);

        foreach (['ember', 'glass', 'moss', 'static'] as $fever) {
            $pieces = array_column($state->pieces, $fever);

            expect(max([0, ...$pieces]))->toBeLessThanOrEqual(3)
                ->and(array_sum($pieces))->toBeLessThanOrEqual(24);
        }
    }

    expect(array_last($transitions)->state->loss)->not->toBeNull()
        ->and(array_last(array_last($transitions)->events)->type)->toBe('match_lost');
})->with(range(1, 20));

test('R4.3 the events tell everyone the hands, both discard piles and all pieces', function (int $number) {
    $transitions = ($this->randomMatch)($number);
    $start = array_shift($transitions)->events[0]->data;
    $hands = $start['hands'];
    $infectionDiscard = array_column($start['infected'], 'cityId');
    $playerDiscard = $pieces = [];

    foreach ($start['infected'] as ['cityId' => $cityId, 'pieces' => $placed]) {
        $pieces[$cityId][$start['fevers'][$this->map->city($cityId)->region->value]] = $placed;
    }

    foreach ($transitions as $transition) {
        foreach ($transition->events as $event) {
            $data = $event->data;

            if ($event->type === 'cards_drawn') {
                array_push($hands[$data['seat']], ...array_values(array_diff($data['cards'], ['epidemic'])));
            }

            if (isset($data['card'])) {
                $hands[$data['seat']] = array_values(array_diff($hands[$data['seat']], [$data['card']]));
                $playerDiscard[] = $data['card'];
            }

            if ($event->type === 'city_infected') {
                $infectionDiscard[] = $data['cityId'];
            }

            if ($event->type === 'city_infected' && $data['pieces'] > 0) {
                $pieces[$data['cityId']][$data['fever']] = ($pieces[$data['cityId']][$data['fever']] ?? 0) + $data['pieces'];
            }

            foreach ($event->type === 'outbreak' ? $data['infected'] : [] as $cityId) {
                $pieces[$cityId][$data['fever']] = ($pieces[$cityId][$data['fever']] ?? 0) + 1;
            }

            if ($event->type === 'infection_shuffled') {
                $infectionDiscard = [];
            }
        }

        expect(array_column($transition->state->seats, 'cards'))->toBe($hands)
            ->and($transition->state->playerDiscard)->toBe($playerDiscard)
            ->and($transition->state->infectionDiscard)->toBe($infectionDiscard)
            ->and($transition->state->pieces)->toEqual($pieces);
    }

    expect($playerDiscard)->not->toBe([]);
})->with(range(1, 20));

test('R4.3 no event tells the seed or the order of a deck', function (int $number) {
    $dataKeys = [
        'game_started' => ['roles', 'hands', 'fevers', 'infected', 'startingSeat'],
        'pawn_moved' => ['seat', 'from', 'to', 'kind', 'link', 'card'],
        'passed' => ['seat', 'actionsLeft'],
        'turn_started' => ['seat'],
        'cards_drawn' => ['seat', 'cards'],
        'rate_increased' => ['step', 'rate'],
        'spread_started' => ['cards'],
        'city_infected' => ['cityId', 'fever', 'pieces', 'epidemic'],
        'outbreak' => ['cityId', 'fever', 'number', 'infected', 'waiting'],
        'infection_shuffled' => ['cards'],
        'card_discarded' => ['seat', 'card'],
        'match_lost outbreaks' => ['reason', 'cityId'],
        'match_lost pieces' => ['reason', 'cityId', 'fever', 'missing'],
        'match_lost player-cards' => ['reason', 'seat', 'cardsLeft'],
    ];
    $events = array_merge(...array_column(($this->randomMatch)($number), 'events'));

    foreach ($events as $event) {
        $name = $event->type === 'match_lost' ? "match_lost {$event->data['reason']}" : $event->type;

        expect(array_keys($event->data))->toBe($dataKeys[$name], $name);

        // Only how many, since the cards themselves would tell the order of the deck.
        if (in_array($event->type, ['spread_started', 'infection_shuffled'], true)) {
            expect($event->data['cards'])->toBeInt();
        }
    }

    expect(json_encode($events))->not->toContain('the secret seed');
})->with(range(1, 20));
