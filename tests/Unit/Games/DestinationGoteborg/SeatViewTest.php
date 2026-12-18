<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\GameEvent;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

/**
 * Seat 0 is the viewer. Every secret it must not see has a marker: the seed, the types ferry, bike and 8,
 * and the trips t11 to t14.
 */
function stateWithMarkedSecrets(Phase $phase): GameState
{
    return GameFixture::state([
        GameFixture::seat(cards: GameFixture::cards('1', '2'), offeredTrips: ['t02'], trips: ['t01']),
        GameFixture::seat(
            cards: GameFixture::cards('ferry', 'ferry', 'ferry'),
            offeredTrips: ['t11'],
            trips: ['t12', 't13'],
            claims: [new ClaimRoute('jarntorget-brunnsparken', VehicleType::Line3, 1)],
            carsLeft: 42,
            score: 4,
        ),
    ], seed: 'marked-seed', phase: $phase, deck: GameFixture::cards('bike', 'bike'), discard: GameFixture::cards('8'), tripDeck: ['t14']);
}

it('shows a seat its own cards and trips and the public table', function () {
    $view = SeatView::for(GameFixture::miniMap(), stateWithMarkedSecrets(Phase::ChooseAction), 0);

    expect($view)
        ->seat->toBe(0)
        ->activeSeat->toBe(0)
        ->cards->toBe(GameFixture::cards('1', '2'))
        ->trips->toBe(['t01'])
        ->offeredTrips->toBe(['t02'])
        ->faceUp->toBe(GameFixture::cards('1', '2', '3', '4', '5'))
        ->deckCount->toBe(2)
        ->discardCount->toBe(1)
        ->tripDeckCount->toBe(1)
        ->and($view->seats[1])->toEqual([
            'carsLeft' => 42,
            'score' => 4,
            'cardCount' => 3,
            'tripCount' => 2,
            'claims' => [new ClaimRoute('jarntorget-brunnsparken', VehicleType::Line3, 1)],
            'trips' => null,
        ]);
});

it('hides every secret before the game ends', function (Phase $phase) {
    $json = json_encode(SeatView::for(GameFixture::miniMap(), stateWithMarkedSecrets($phase), 0), JSON_THROW_ON_ERROR);

    expect($json)->toContain('t01', 't02')
        ->not->toContain('marked-seed')
        ->not->toContain('ferry')
        ->not->toContain('bike')
        ->not->toContain('"8"')
        ->not->toContain('t11')
        ->not->toContain('t12')
        ->not->toContain('t13')
        ->not->toContain('t14');
})->with(array_filter(Phase::cases(), fn (Phase $phase) => $phase !== Phase::Finished));

it('sends exactly the chosen fields', function () {
    $sent = [
        'seat', 'phase', 'activeSeat', 'turnOrder', 'turnsLeft', 'faceUp', 'deckCount', 'discardCount',
        'tripDeckCount', 'cards', 'trips', 'offeredTrips', 'seats',
    ];
    $kept = ['map'];
    $view = SeatView::for(GameFixture::miniMap(), stateWithMarkedSecrets(Phase::ChooseAction), 0);
    $properties = array_column(new ReflectionClass(SeatView::class)->getProperties(), 'name');

    // A new property belongs in one of the two lists.
    expect(array_keys($view->jsonSerialize()))->toBe($sent)
        ->and($properties)->toEqualCanonicalizing([...$sent, ...$kept]);
});

it('shows the trips of every seat after the game ends but still hides the seed', function () {
    $json = json_encode(SeatView::for(GameFixture::miniMap(), stateWithMarkedSecrets(Phase::Finished), 0), JSON_THROW_ON_ERROR);

    expect($json)->toContain('t01', 't12', 't13')
        ->not->toContain('marked-seed');
});

it('keeps drawn cards and trips out of public event data', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state(
        [GameFixture::seat(), GameFixture::seat()],
        deck: GameFixture::cards('ferry', 'ferry'),
        tripDeck: ['t11', 't12', 't13'],
    );

    $blind = $engine->apply($state, 0, new DrawBlind);
    $offered = $engine->apply($state, 0, new DrawTrips);
    $kept = $engine->apply($offered->state, 0, new KeepTrips(['t12']));

    expect($blind->events)->toEqual([new GameEvent('blind_card_drawn', ['seat' => 0], [0 => ['type' => 'ferry']])])
        ->and($offered->events)->toEqual([new GameEvent('trips_offered', ['seat' => 0, 'count' => 3], [0 => ['tripIds' => ['t11', 't12', 't13']]])])
        ->and($kept->events)->toEqual([new GameEvent('trips_kept', ['seat' => 0, 'count' => 1], [0 => ['tripIds' => ['t12']]])]);
});

it('never names a trip or the seed in public event data, and gives private data only to its own seat', function () {
    foreach (GameFixture::randomGame(4, 'marked-seed') as $transition) {
        foreach ($transition->events as $event) {
            expect(json_encode($event->public, JSON_THROW_ON_ERROR))
                ->not->toMatch('/"t\d\d"/')
                ->not->toContain('marked-seed');

            foreach ($event->private as $seat => $data) {
                $own = $transition->state->seats[$seat];

                expect(array_diff($data['tripIds'] ?? [], $own->trips, $own->offeredTrips))->toBe([]);
            }
        }
    }
});

it('gives each seat its own starting hand in private when the game starts', function () {
    $transition = GameFixture::engine()->start(2, 'alpha');
    $started = $transition->events[0];

    expect($started->type)->toBe('game_started')
        ->and($started->public)->toBe(['turnOrder' => $transition->state->turnOrder])
        ->and($started->private)->toBe(array_map(fn ($seat) => [
            'cards' => array_column($seat->cards, 'value'),
            'tripIds' => $seat->offeredTrips,
        ], $transition->state->seats));
});
