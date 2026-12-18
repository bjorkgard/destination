<?php

use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\GuidedGame;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\OpenRoutes;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Scoring\TripCompletion;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Games\DestinationGoteborg\Transition;
use App\Games\DestinationGoteborg\VehicleType;

beforeEach(function () {
    $this->map = GameMap::fromFile(__DIR__.'/../../../../resources/maps/goteborg.json');
    $this->guide = new GuidedGame(new Engine($this->map), $this->map);
});

/**
 * @return list<string>
 */
function guideHand(SeatState $seat): array
{
    $values = array_column($seat->cards, 'value');
    sort($values);

    return $values;
}

/**
 * @param  list<Transition>  $transitions
 */
function guideLastState(array $transitions): GameState
{
    return $transitions[array_key_last($transitions)]->state;
}

function guideIsOpen(GameMap $map, GameState $state, string $routeId): bool
{
    return isset(OpenRoutes::for($map, array_column($state->seats, 'claims'), 0, $state->seats[0]->carsLeft)[$routeId]);
}

it('deals the start of the guide', function () {
    $state = $this->guide->start()->state;
    $cards = [...$state->deck, ...$state->discard, ...$state->faceUp, ...array_merge(...array_column($state->seats, 'cards'))];
    $counts = array_count_values(array_column($cards, 'value'));

    expect($state->phase)->toBe(Phase::StartingTrips)
        ->and($state->turnOrder)->toBe([0, 1, 2])
        ->and(guideHand($state->seats[0]))->toBe(['1', '5', '5', 'taxi'])
        ->and(array_column($state->faceUp, 'value'))->toBe(['3', '5', 'taxi', 'ferry', 'bike'])
        ->and($state->seats[0]->offeredTrips)->toBe(['t02', 't05', 't32'])
        ->and(count($state->deck))->toBe(93)
        ->and($state->discard)->toBe([])
        // 29 after the deal, and each bot has returned one.
        ->and(count($state->tripDeck))->toBe(31)
        ->and(array_column($state->seats, 'carsLeft'))->toBe([45, 45, 45])
        ->and($counts)->toEqual(['1' => 12, '2' => 12, '3' => 12, '4' => 12, '5' => 12, '8' => 12, 'ferry' => 12, 'bike' => 12, 'taxi' => 14])
        ->and(array_map(fn (SeatState $seat) => count($seat->trips), $state->seats))->toBe([0, 2, 2]);
});

it('waits for a move by the person in steps 2 to 6 only', function () {
    expect(array_keys($this->guide->play()))->toBe([2, 3, 4, 5, 6]);
});

it('keeps trips A and B in step 2', function () {
    $state = guideLastState($this->guide->play()[2]);

    expect($state->seats[0]->trips)->toBe(['t02', 't05'])
        ->and(count($state->tripDeck))->toBe(32)
        ->and($state->phase)->toBe(Phase::ChooseAction)
        ->and($state->activeSeat)->toBe(0);
});

it('takes the face-up Line 5 in step 3', function () {
    $state = guideLastState($this->guide->play()[3]);

    expect(guideHand($state->seats[0]))->toBe(['1', '5', '5', '5', 'taxi'])
        ->and(array_column($state->faceUp, 'value'))->toBe(['3', 'taxi', 'ferry', 'bike', '4'])
        ->and(count($state->deck))->toBe(92)
        ->and($state->phase)->toBe(Phase::ChooseSecondCard);
});

it('draws from the deck in step 4, and the bots play after it', function () {
    [$own, $anna, $erikFirst, $erikSecond] = $this->guide->play()[4];
    $state = $erikSecond->state;

    expect(guideHand($own->state->seats[0]))->toBe(['1', '5', '5', '5', '8', 'taxi'])
        ->and(count($own->state->deck))->toBe(91)
        ->and($anna->state->seats[1]->claims)->toEqual([new ClaimRoute('korsvagen-sankt-sigfrids-plan', VehicleType::Line5, 0)])
        ->and($state->seats[1]->score)->toBe(1)
        ->and($state->seats[1]->carsLeft)->toBe(44)
        ->and($erikFirst->events[0]->public)->toBe(['seat' => 2, 'type' => 'ferry'])
        ->and(array_column($erikFirst->state->faceUp, 'value'))->toBe(['3', 'taxi', 'bike', '4', '2'])
        ->and($erikSecond->events[0]->type)->toBe('blind_card_drawn')
        ->and(count($state->deck))->toBe(89)
        ->and(count($state->discard))->toBe(1)
        ->and($state->activeSeat)->toBe(0);
});

it('claims the Line 5 route in step 5, which closes its parallel route', function () {
    [$own, $anna, , $erikKeeps] = $this->guide->play()[5];
    $state = $erikKeeps->state;

    expect($own->state->seats[0]->score)->toBe(4)
        ->and($own->state->seats[0]->carsLeft)->toBe(42)
        ->and(guideHand($own->state->seats[0]))->toBe(['1', '8', 'taxi'])
        ->and(guideIsOpen($this->map, $own->state, 'hjalmar-brantingsplatsen-brunnsparken-b'))->toBeFalse()
        ->and($anna->state->seats[1]->claims[1])->toEqual(new ClaimRoute('mariaplan-klippan', VehicleType::Line3, 0))
        ->and($state->seats[1]->score)->toBe(2)
        ->and($state->seats[1]->carsLeft)->toBe(43)
        ->and(count($state->seats[2]->trips))->toBe(3)
        ->and(count($state->tripDeck))->toBe(31)
        ->and(count($state->discard))->toBe(5)
        ->and($state->activeSeat)->toBe(0);
});

it('claims with the taxi in step 6, which completes trip A', function () {
    $transitions = $this->guide->play()[6];
    $state = guideLastState($transitions);
    $routes = array_map(fn (ClaimRoute $claim) => $this->map->route($claim->routeId), $state->seats[0]->claims);

    expect($transitions)->toHaveCount(1)
        ->and($state->seats[0]->claims[1])->toEqual(new ClaimRoute('jarntorget-brunnsparken-a', VehicleType::Line1, 1))
        ->and($state->seats[0]->score)->toBe(6)
        ->and($state->seats[0]->carsLeft)->toBe(40)
        ->and(guideHand($state->seats[0]))->toBe(['8'])
        ->and(count($state->discard))->toBe(7)
        ->and(TripCompletion::isComplete($this->map->trip('t02'), $routes))->toBeTrue()
        ->and(TripCompletion::isComplete($this->map->trip('t05'), $routes))->toBeFalse()
        ->and(guideIsOpen($this->map, $state, 'jarntorget-brunnsparken-b'))->toBeFalse();
});

it('offers the step 6 claim with one way to pay only', function () {
    $engine = new Engine($this->map);
    $before = guideLastState($this->guide->play()[5]);
    $claims = array_filter(
        $engine->legalActions($before, 0),
        fn ($action) => $action instanceof ClaimRoute && $action->routeId === 'jarntorget-brunnsparken-a',
    );

    expect(array_values($claims))->toEqual([new ClaimRoute('jarntorget-brunnsparken-a', VehicleType::Line1, 1)]);
});
