<?php

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\Pass;
use App\Games\DestinationGoteborg\GameEvent;
use App\Games\DestinationGoteborg\IllegalAction;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\VehicleType;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

it('keeps all 110 cards in play through 500 random actions', function () {
    $actions = 0;

    for ($game = 0; $actions < 500; $game++) {
        foreach (GameFixture::randomGame(2 + $game % 4, "walk-{$game}") as $transition) {
            $state = $transition->state;
            $cards = [...$state->deck, ...$state->discard, ...$state->faceUp];

            foreach ($state->seats as $seat) {
                array_push($cards, ...$seat->cards);
            }

            $counts = array_count_values(array_map(fn (VehicleType $card) => $card->value, $cards));
            ksort($counts);

            expect($counts)->toEqual(
                ['1' => 12, '2' => 12, '3' => 12, '4' => 12, '5' => 12, '8' => 12, 'ferry' => 12, 'bike' => 12, 'taxi' => 14],
            );
            $actions++;
        }
    }
});

it('passes the turn on after two cards', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()]);

    $first = $engine->apply($state, 0, new DrawFaceUp(1))->state;
    $second = $engine->apply($first, 0, new DrawBlind)->state;

    expect($first->phase)->toBe(Phase::ChooseSecondCard)
        ->and($first->activeSeat)->toBe(0)
        ->and($second->phase)->toBe(Phase::ChooseAction)
        ->and($second->activeSeat)->toBe(1)
        ->and($second->seats[0]->cards)->toBe(GameFixture::cards('2', 'bike'))
        ->and($second->faceUp)->toHaveCount(5);
});

it('ends the turn when a face-up taxi is taken', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], faceUp: GameFixture::cards('taxi', '2', '3', '4', '5'));

    $next = GameFixture::engine()->apply($state, 0, new DrawFaceUp(0))->state;

    expect($next->seats[0]->cards)->toBe([VehicleType::Taxi])
        ->and($next->phase)->toBe(Phase::ChooseAction)
        ->and($next->activeSeat)->toBe(1);
});

it('does not offer a face-up taxi, a claim, trips or a pass as the second card', function () {
    $state = GameFixture::state(
        [GameFixture::seat(cards: GameFixture::cards('ferry')), GameFixture::seat()],
        phase: Phase::ChooseSecondCard,
        faceUp: GameFixture::cards('1', 'taxi', '3', '4', 'taxi'),
        tripDeck: ['t01'],
    );

    expect(GameFixture::engine()->legalActions($state, 0))
        ->toEqual([new DrawFaceUp(0), new DrawFaceUp(2), new DrawFaceUp(3), new DrawBlind]);
});

it('does not end the turn when the first blind card is a taxi', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: GameFixture::cards('taxi', 'taxi', 'bike'));

    $next = GameFixture::engine()->apply($state, 0, new DrawBlind)->state;

    expect($next->seats[0]->cards)->toBe([VehicleType::Taxi])
        ->and($next->phase)->toBe(Phase::ChooseSecondCard)
        ->and($next->activeSeat)->toBe(0);
});

it('replaces a row with three taxis once per draw and lets a second such row stay', function () {
    $engine = GameFixture::engine();
    $state = GameFixture::state(
        [GameFixture::seat(), GameFixture::seat()],
        faceUp: GameFixture::cards('1', 'taxi', 'taxi', '2', '3'),
        deck: GameFixture::cards('taxi', 'taxi', 'taxi', 'taxi', '4', '5', '8', 'bike', 'bike', 'bike', 'bike', 'bike'),
    );

    $first = $engine->apply($state, 0, new DrawFaceUp(0))->state;
    $second = $engine->apply($first, 0, new DrawFaceUp(3))->state;

    expect($first->faceUp)->toBe(GameFixture::cards('taxi', 'taxi', 'taxi', '4', '5'))
        ->and($first->discard)->toBe(GameFixture::cards('taxi', 'taxi', '2', '3', 'taxi'))
        ->and($second->faceUp)->toBe(GameFixture::cards('bike', 'bike', 'bike', 'bike', 'bike'));
});

it('keeps a row with two taxis', function () {
    $state = GameFixture::state(
        [GameFixture::seat(), GameFixture::seat()],
        faceUp: GameFixture::cards('1', 'taxi', '2', '3', '4'),
        deck: GameFixture::cards('taxi', 'bike'),
    );

    $next = GameFixture::engine()->apply($state, 0, new DrawFaceUp(0))->state;

    expect($next->faceUp)->toBe(GameFixture::cards('taxi', '2', '3', '4', 'taxi'))
        ->and($next->discard)->toBe([]);
});

it('shuffles the discard pile into an empty deck', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: [], discard: GameFixture::cards('8', '8', '8'));

    $transition = GameFixture::engine()->apply($state, 0, new DrawBlind);

    expect($transition->state->seats[0]->cards)->toBe([VehicleType::Line8])
        ->and($transition->state->deck)->toBe(GameFixture::cards('8', '8'))
        ->and($transition->state->discard)->toBe([])
        ->and($transition->state->shuffleCount)->toBe($state->shuffleCount + 1)
        ->and(array_map(fn (GameEvent $event) => $event->type, $transition->events))->toBe(['deck_shuffled', 'blind_card_drawn']);
});

it('leaves the row short when the deck and the discard pile are empty', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: []);

    $next = GameFixture::engine()->apply($state, 0, new DrawFaceUp(0))->state;

    expect($next->faceUp)->toBe(GameFixture::cards('2', '3', '4', '5'))
        ->and(GameFixture::engine()->legalActions($next, 0))->not->toContainEqual(new DrawBlind);
});

it('ends the turn after one card when no legal second card exists', function (Action $draw, array $row, array $deck) {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: $deck, faceUp: $row);

    $next = GameFixture::engine()->apply($state, 0, $draw)->state;

    expect($next->seats[0]->cards)->toHaveCount(1)
        ->and($next->phase)->toBe(Phase::ChooseAction)
        ->and($next->activeSeat)->toBe(1);
})->with([
    'only taxis left' => [new DrawFaceUp(0), GameFixture::cards('1', 'taxi'), []],
    'last face-up card' => [new DrawFaceUp(0), GameFixture::cards('1'), []],
    'last blind card' => [new DrawBlind, [], GameFixture::cards('1')],
]);

it('allows a pass when nothing else is legal', function () {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()], deck: [], faceUp: []);

    expect(GameFixture::engine()->legalActions($state, 0))->toEqual([new Pass]);
});

it('does not allow a pass when another action is legal', function (array $change, Action $alternative) {
    $cards = $change['cards'] ?? [];
    unset($change['cards']);
    $state = GameFixture::state(
        [GameFixture::seat(cards: $cards), GameFixture::seat()],
        ...['deck' => [], 'faceUp' => [], ...$change],
    );

    expect(GameFixture::engine()->legalActions($state, 0))->toEqual([$alternative]);
})->with([
    'face-up taxi' => [['faceUp' => GameFixture::cards('taxi')], new DrawFaceUp(0)],
    'card in the deck' => [['deck' => GameFixture::cards('1')], new DrawBlind],
    'card in the discard pile' => [['discard' => GameFixture::cards('1')], new DrawBlind],
    'trip in the trip deck' => [['tripDeck' => ['t01']], new DrawTrips],
    'route to claim' => [['cards' => GameFixture::cards('ferry')], new ClaimRoute('jarntorget-lindholmen', VehicleType::Ferry, 0)],
]);

it('rejects an illegal action and leaves the state unchanged', function (int $seat, Action $action) {
    $state = GameFixture::state([GameFixture::seat(), GameFixture::seat()]);
    $before = $state->toArray();

    expect(fn () => GameFixture::engine()->apply($state, $seat, $action))->toThrow(IllegalAction::class)
        ->and($state->toArray())->toBe($before);
})->with([
    'wrong seat' => [1, new DrawBlind],
    'unknown seat' => [7, new DrawBlind],
    'card outside the row' => [0, new DrawFaceUp(5)],
    'pass while drawing is possible' => [0, new Pass],
    'trips from an empty trip deck' => [0, new DrawTrips],
]);
