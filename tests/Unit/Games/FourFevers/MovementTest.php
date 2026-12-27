<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\MoveKind;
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

    // The start of a match and 500 random legal actions, always the same ones.
    $this->randomMatch = function (): array {
        $random = new Randomizer(new Mt19937(48));
        $transitions = [$this->engine->start(3, Difficulty::Standard, 'the secret seed')];

        for ($count = 0; $count < 500; $count++) {
            $state = array_last($transitions)->state;
            $legal = $this->engine->legalActions($state, $state->activeSeat);
            $transitions[] = $this->engine->apply($state, $state->activeSeat, $legal[$random->getInt(0, count($legal) - 1)]);
        }

        return $transitions;
    };
});

test('R4.1 R3.8 a turn has four actions, and then the next seat has the turn, with the first seat after the last', function () {
    $state = ($this->position)()->with(activeSeat: 1);

    foreach ([1, 2, 0, 1] as $seat) {
        foreach ([4, 3, 2, 1] as $actionsLeft) {
            expect([$state->activeSeat, $state->actionsLeft])->toBe([$seat, $actionsLeft]);

            $drive = new Move(MoveKind::DriveOrFerry, $state->seats[$seat]->cityId === 'goteborg' ? 'rotterdam' : 'goteborg');
            $transition = $this->engine->apply($state, $seat, $drive);
            $state = $transition->state;
        }

        expect(array_column($transition->events, 'type'))->toBe(['pawn_moved', 'turn_started'])
            ->and($transition->events[1]->data)->toBe(['seat' => ($seat + 1) % 3]);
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
        new GameEvent('turn_started', ['seat' => 1]),
    ]);
    expect($transition->state)->toEqual($state->with(activeSeat: 1, actionsLeft: 4));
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
    expect(($this->randomMatch)())->toEqual(($this->randomMatch)());
});

test('R4.3 the events tell everyone the hands and both discard piles, and no card is lost or doubled', function () {
    $cities = array_keys($this->map->cities);
    $playerCards = [
        ...$cities, 'airlift', 'forecast', 'government-grant', 'one-quiet-night', 'resilient-population', ...array_fill(0, 5, 'epidemic'),
    ];
    $transitions = ($this->randomMatch)();
    $start = array_shift($transitions)->events[0]->data;
    $hands = $start['hands'];
    $infectionDiscard = array_column($start['infected'], 'cityId');
    $playerDiscard = [];

    foreach ($transitions as $transition) {
        $state = $transition->state;
        $card = $transition->events[0]->data['card'] ?? null;

        if ($card !== null) {
            $seat = $transition->events[0]->data['seat'];
            $hands[$seat] = array_values(array_diff($hands[$seat], [$card]));
            $playerDiscard[] = $card;
        }

        expect(array_column($state->seats, 'cards'))->toBe($hands)
            ->and($state->playerDiscard)->toBe($playerDiscard)
            ->and($state->infectionDiscard)->toBe($infectionDiscard)
            ->and([...$state->playerDeck, ...$state->playerDiscard, ...array_merge(...$hands)])->toEqualCanonicalizing($playerCards)
            ->and([...$state->infectionDeck, ...$state->infectionDiscard])->toEqualCanonicalizing($cities);
    }

    expect($playerDiscard)->not->toBe([]);
});

test('R4.3 no event tells the seed or the order of a deck', function () {
    $dataKeys = [
        'game_started' => ['roles', 'hands', 'fevers', 'infected', 'startingSeat'],
        'pawn_moved' => ['seat', 'from', 'to', 'kind', 'link', 'card'],
        'passed' => ['seat', 'actionsLeft'],
        'turn_started' => ['seat'],
    ];
    $events = array_merge(...array_column(($this->randomMatch)(), 'events'));

    foreach ($events as $event) {
        expect(array_keys($event->data))->toBe($dataKeys[$event->type]);
    }

    expect(json_encode($events))->not->toContain('the secret seed');
});
