<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\GameEvent;
use App\Games\DestinationGoteborg\IllegalAction;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('lists every valid payment for a route once', function (string $routeId, array $cards, array $payments) {
    $state = GameFixture::state([GameFixture::seat(cards: $cards), GameFixture::seat()]);

    $expected = array_map(fn (array $payment) => new ClaimRoute($routeId, ...$payment), $payments);

    expect(GameFixture::claims($state, 0, $routeId))->toHaveCount(count($expected))->toEqualCanonicalizing($expected);
})->with([
    'coloured route with its own type and a taxi' => [
        'jarntorget-linneplatsen-a',
        GameFixture::cards('1', '1', '2', '2', 'taxi'),
        [[VehicleType::Line1, 0], [VehicleType::Line1, 1]],
    ],
    'coloured route with only taxis' => [
        'jarntorget-linneplatsen-a',
        GameFixture::cards('taxi', 'taxi', 'taxi'),
        [[null, 2]],
    ],
    'coloured route with too few cards' => [
        'jarntorget-linneplatsen-a',
        GameFixture::cards('1', '2', '2'),
        [],
    ],
    'grey route with one type and taxis' => [
        'brunnsparken-korsvagen-a',
        GameFixture::cards('1', '5', '5', 'taxi', 'taxi'),
        [[VehicleType::Line1, 1], [VehicleType::Line5, 0], [VehicleType::Line5, 1], [null, 2]],
    ],
    'grey route with two different types' => [
        'brunnsparken-korsvagen-a',
        GameFixture::cards('1', '5'),
        [],
    ],
]);

it('spends cards and cars, adds points and discards the cards', function () {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('1', '3', 'taxi', '3', '3', 'taxi'), score: 5),
        GameFixture::seat(),
    ], discard: GameFixture::cards('8'));
    $claim = new ClaimRoute('brunnsparken-lindholmen', VehicleType::Line3, 1);

    $transition = GameFixture::engine()->apply($state, 0, $claim);
    $seat = $transition->state->seats[0];

    expect($seat->cards)->toBe(GameFixture::cards('1', 'taxi'))
        ->and($seat->carsLeft)->toBe(41)
        ->and($seat->score)->toBe(12)
        ->and($seat->claims)->toEqual([$claim])
        ->and($transition->state->discard)->toEqualCanonicalizing(GameFixture::cards('8', 'taxi', '3', '3', '3'))
        ->and($transition->state->phase)->toBe(Phase::ChooseAction)
        ->and($transition->state->activeSeat)->toBe(1)
        ->and($transition->events)->toEqual([new GameEvent('route_claimed', [
            'seat' => 0,
            'routeId' => 'brunnsparken-lindholmen',
            'type' => '3',
            'taxis' => 1,
            'points' => 7,
        ])]);
});

it('gives points by route length', function (string $routeId, int $length, int $points) {
    $state = GameFixture::state([
        GameFixture::seat(cards: array_fill(0, 6, VehicleType::Taxi)),
        GameFixture::seat(),
    ]);

    $next = GameFixture::engine()->apply($state, 0, new ClaimRoute($routeId, null, $length))->state;

    expect($next->seats[0]->score)->toBe($points);
})->with([
    ['jarntorget-lindholmen', 1, 1],
    ['jarntorget-linneplatsen-a', 2, 2],
    ['jarntorget-brunnsparken', 3, 4],
    ['linneplatsen-lindholmen', 4, 7],
    ['korsvagen-angered', 5, 10],
    ['brunnsparken-angered', 6, 15],
]);

it('fills a short row with the cards that a claim discards', function () {
    $state = GameFixture::state(
        [GameFixture::seat(cards: GameFixture::cards('1', '1')), GameFixture::seat()],
        deck: [],
        faceUp: GameFixture::cards('8'),
    );

    $next = GameFixture::engine()->apply($state, 0, new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0))->state;

    expect($next->faceUp)->toBe(GameFixture::cards('8', '1', '1'))
        ->and($next->discard)->toBe([]);
});

it('does not replace a full row with three taxis, because a claim draws no card', function () {
    $row = GameFixture::cards('taxi', 'taxi', 'taxi', '4', '5');
    $state = GameFixture::state([GameFixture::seat(cards: GameFixture::cards('ferry')), GameFixture::seat()], faceUp: $row);

    $next = GameFixture::engine()->apply($state, 0, new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0))->state;

    expect($next->faceUp)->toBe($row);
});

it('does not allow a route longer than the remaining cars', function (int $carsLeft, int $payments) {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('3', '3', '3', '3'), carsLeft: $carsLeft),
        GameFixture::seat(),
    ]);

    expect(GameFixture::claims($state, 0, 'brunnsparken-lindholmen'))->toHaveCount($payments);
})->with(['one car short' => [3, 0], 'exactly enough' => [4, 1]]);

it('does not allow a claimed or a retired route', function (string $routeId) {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('2', '2', '2', '2', '3', '3', '3')),
        GameFixture::seat(claims: [new ClaimRoute('jarntorget-brunnsparken', VehicleType::Line3, 0)]),
    ]);

    expect(GameFixture::claims($state, 0, $routeId))->toBe([]);
})->with(['claimed' => 'jarntorget-brunnsparken', 'retired' => 'jarntorget-korsvagen']);

it('closes the parallel route for others with 2 or 3 seats only', function (int $seats, int $payments) {
    $state = GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('2', '2')),
        GameFixture::seat(claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)]),
        ...array_fill(0, $seats - 2, GameFixture::seat()),
    ]);

    expect(GameFixture::claims($state, 0, 'jarntorget-linneplatsen-b'))->toHaveCount($payments);
})->with([[2, 0], [3, 0], [4, 1], [5, 1]]);

it('does not allow one seat to hold both parallel routes', function () {
    $state = GameFixture::state([
        GameFixture::seat(
            cards: GameFixture::cards('2', '2'),
            claims: [new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0)],
        ),
        ...array_fill(0, 4, GameFixture::seat()),
    ]);

    expect(GameFixture::claims($state, 0, 'jarntorget-linneplatsen-b'))->toBe([]);
});

it('rejects a payment the seat cannot make', function () {
    $state = GameFixture::state([GameFixture::seat(cards: GameFixture::cards('1')), GameFixture::seat()]);

    GameFixture::engine()->apply($state, 0, new ClaimRoute('jarntorget-linneplatsen-a', VehicleType::Line1, 0));
})->throws(IllegalAction::class);
