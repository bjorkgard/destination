<?php

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Bots\CheapestTrip;
use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Bots\LevelBots;
use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\VehicleType;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

/**
 * Let seat 0 choose on the mini map.
 */
function botChoice(Bot $bot, GameState $state, string $seed = 'bot'): Action
{
    return $bot->choose(
        SeatView::for(GameFixture::miniMap(), $state, 0),
        GameFixture::engine()->legalActions($state, 0),
        new Randomizer(new Xoshiro256StarStar(hash('sha256', $seed, true))),
    );
}

/**
 * @return list<Action> Every different action that seat 0 chooses over 100 seeds.
 */
function easyChoices(GameState $state): array
{
    $choices = [];

    foreach (range(1, 100) as $seed) {
        $choice = botChoice(new EasyBot, $state, "seed-{$seed}");
        $choices[serialize($choice)] = $choice;
    }

    return array_values($choices);
}

it('always returns one of the given legal actions over 20 full games', function (string $botClass) {
    $bot = new $botClass;
    $map = GameMap::fromFile(__DIR__.'/../../../../resources/maps/goteborg.json');
    $engine = new Engine($map);
    $random = new Randomizer(new Xoshiro256StarStar(hash('sha256', 'full games', true)));

    foreach (range(0, 19) as $game) {
        $state = $engine->start(2 + $game % 4, "game-{$game}")->state;

        while ($state->phase !== Phase::Finished) {
            $seat = $state->seatToAct();
            $legalActions = $engine->legalActions($state, $seat);
            $action = $bot->choose(SeatView::for($map, $state, $seat), $legalActions, $random);

            expect($action)->toBeIn($legalActions);

            $state = $engine->apply($state, $seat, $action)->state;
        }
    }
})->with([
    'easy' => [EasyBot::class],
    'normal' => [NormalBot::class],
]);

it('makes the easy bot draw only cards that may help an open trip', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('1', '1'), trips: ['t04']),
        GameFixture::seat(),
    ], faceUp: GameFixture::cards('1', '2', '3', 'ferry', 'taxi'), tripDeck: ['t05']);

    expect(easyChoices($state))->toEqualCanonicalizing([new DrawFaceUp(3), new DrawFaceUp(4), new DrawBlind]);
});

it('makes the easy bot claim only routes on a shortest path for an open trip', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('1', '1', 'ferry'), trips: ['t04']),
        GameFixture::seat(),
    ], deck: [], faceUp: GameFixture::cards('1', '2', '3', '4', '5'));

    expect(easyChoices($state))->toEqual([new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0)]);
});

it('makes the easy bot choose among all legal actions when no trip is open', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], faceUp: [], tripDeck: ['t05']);

    expect(easyChoices($state))->toEqualCanonicalizing([new DrawBlind, new DrawTrips]);
});

it('makes the normal bot claim the last missing route of a trip when it can pay', function (array $trips, array $cards, int $taxis) {
    $state = GameFixture::state([
        GameFixture::seat(
            cards: GameFixture::cards(...$cards),
            trips: $trips,
            claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)],
            carsLeft: 43,
        ),
        GameFixture::seat(),
    ]);

    expect(botChoice(new NormalBot, $state))->toEqual(new ClaimRoute('linneplatsen-korsvagen', VehicleType::Line8, $taxis));
})->with([
    'with its own type' => [['t03'], ['8', '8', '8', 'taxi'], 0],
    'with a taxi that a longer route could use' => [['t03', 't12'], ['8', '8', 'taxi', '4', '4'], 1],
]);

it('makes the normal bot complete a trip although a better trip has reserved the cars', function (array $cards, ?int $turnsLeft) {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('ferry', ...$cards), trips: ['t09', 't04'], carsLeft: 8),
        GameFixture::seat(),
    ], turnsLeft: $turnsLeft);

    expect(botChoice(new NormalBot, $state))->toEqual(new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0));
})->with([
    'before the last round' => [[], null],
    'on its last turn' => [['1', '1'], 1],
    'on its last turn, with a claim for more points' => [['4', '4', '4', '4', '4', '4'], 1],
]);

it('makes the normal bot complete the trip with the best total result', function (int $carsLeft, ?int $turnsLeft, string $routeId) {
    $state = GameFixture::state([
        GameFixture::seat(
            cards: GameFixture::cards('ferry', '4', '4', '4', '4', '4', '4', 'bike', 'bike', 'bike', 'bike', 'bike'),
            trips: ['t04', 't12', 't14'],
            carsLeft: $carsLeft,
        ),
        GameFixture::seat(),
    ], turnsLeft: $turnsLeft);

    expect(botChoice(new NormalBot, $state))->toHaveProperty('routeId', $routeId);
})->with([
    'every trip stays possible' => [45, null, 'brunnsparken-angered'],
    'the claim with the most points costs two other trips' => [6, null, 'korsvagen-angered'],
    'no other trip can be completed after the last turn' => [6, 1, 'brunnsparken-angered'],
]);

it('makes the normal bot give up a trip only when no path fits its cars', function (int $carsLeft, Action $action) {
    // The path with the fewest missing cards needs 11 cars, and the shortest path needs 8.
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('4', '4', '4', '4', '4', '4'), trips: ['t09'], carsLeft: $carsLeft),
        GameFixture::seat(),
    ], faceUp: GameFixture::cards('1', '2', '8', '3', '5'));

    expect(botChoice(new NormalBot, $state))->toEqual($action);
})->with([
    'the shortest path fits exactly' => [8, new DrawFaceUp(2)],
    'no path fits' => [7, new ClaimRoute('brunnsparken-angered', VehicleType::Line4, 0)],
]);

it('makes the normal bot claim a contested route before a longer one', function (array $rivalClaims, string $routeId) {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('8', '8', '8', 'bike', 'bike', 'bike', 'bike', 'bike'), trips: ['t09']),
        GameFixture::seat(claims: $rivalClaims),
    ]);

    expect(botChoice(new NormalBot, $state))->toHaveProperty('routeId', $routeId);
})->with([
    'no rival' => [[], 'korsvagen-angered'],
    'a rival at one end of the shorter route' => [[new ClaimRoute('linneplatsen-lindholmen', VehicleType::Line1, 0)], 'linneplatsen-korsvagen'],
]);

it('makes the normal bot save taxis for a longer route', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('8', '8', 'taxi', 'bike', 'bike', 'bike'), trips: ['t09']),
        GameFixture::seat(),
    ], faceUp: GameFixture::cards('1', '2', 'bike', '3', '4'));

    expect(botChoice(new NormalBot, $state))->toEqual(new DrawFaceUp(2));
});

it('makes the normal bot pay for a grey route with a type that no other planned route needs', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('4', '4', '4', '4', '4', '1', '1', '1', '1'), trips: ['t15']),
        GameFixture::seat(),
    ]);

    expect(botChoice(new NormalBot, $state))->toEqual(new ClaimRoute('brunnsparken-lindholmen', VehicleType::Line1, 0));
});

it('makes the normal bot plan around a closed parallel route', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('2', '2'), trips: ['t01']),
        GameFixture::seat(claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)]),
    ], faceUp: GameFixture::cards('1', '3', '4', '5', 'ferry'));

    expect(botChoice(new NormalBot, $state))->toEqual(new DrawFaceUp(4));
});

it('makes the normal bot draw trips only when its trips are done and every seat has enough cars', function (array $trips, int $rivalCars, bool $drawsTrips) {
    $state = GameFixture::state([
        GameFixture::seat(
            trips: $trips,
            claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)],
            carsLeft: 43,
        ),
        GameFixture::seat(carsLeft: $rivalCars),
    ], tripDeck: ['t05']);

    expect(botChoice(new NormalBot, $state) instanceof DrawTrips)->toBe($drawsTrips);
})->with([
    'trips done' => [['t01'], 45, true],
    'a trip is open' => [['t01', 't12'], 45, false],
    'a rival is almost out of cars' => [['t01'], 5, false],
]);

it('makes the normal bot return trips that it lacks the cars for', function () {
    $state = GameFixture::state([
        GameFixture::seat(offeredTrips: ['t09', 't04', 't15'], carsLeft: 4),
        GameFixture::seat(),
    ], phase: Phase::ChooseTrips);

    expect(botChoice(new NormalBot, $state))->toEqual(new KeepTrips(['t04']));
});

it('makes the normal bot take the most points on its last turn', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('4', '4', '4', '4', '4', '4', '1', '1'), trips: ['t04']),
        GameFixture::seat(carsLeft: 2),
    ], turnsLeft: 1);

    expect(botChoice(new NormalBot, $state))->toEqual(new ClaimRoute('brunnsparken-angered', VehicleType::Line4, 0));
});

it('finds the trip that takes the fewest cars from the routes of the seat', function (array $seat, string $expected) {
    $state = GameFixture::state([GameFixture::seat(...$seat), GameFixture::seat()], phase: Phase::ChooseTrips);

    $choice = CheapestTrip::choose(SeatView::for(GameFixture::miniMap(), $state, 0));

    expect($choice->tripIds)->toBe([$expected]);
})->with([
    'the shortest path' => [['offeredTrips' => ['t02', 't01', 't05']], 't01'],
    'own routes are free' => [
        ['offeredTrips' => ['t01', 't02', 't05'], 'claims' => [new ClaimRoute('jarntorget-brunnsparken', VehicleType::Line3, 0)]],
        't02',
    ],
    'a trip within the cars left' => [['offeredTrips' => ['t05', 't12', 't04'], 'carsLeft' => 1], 't04'],
    'the fewest points when none is possible' => [['offeredTrips' => ['t05', 't12', 't09'], 'carsLeft' => 1], 't12'],
    'a path longer than the cars left' => [['offeredTrips' => ['t08', 't12'], 'carsLeft' => 2], 't12'],
]);

it('offers a bot for easy and normal only', function () {
    expect(LevelBots::levels())->toBe([BotLevel::Easy, BotLevel::Normal])
        ->and(LevelBots::for(BotLevel::Easy))->toBeInstanceOf(EasyBot::class)
        ->and(LevelBots::for(BotLevel::Normal))->toBeInstanceOf(NormalBot::class)
        ->and(fn () => LevelBots::for(BotLevel::Hard))->toThrow(LogicException::class, 'hard');
});
