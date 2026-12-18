<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Actions\Pass;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Route;
use App\Games\DestinationGoteborg\Map\Trip;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use InvalidArgumentException;
use LogicException;

final readonly class Engine
{
    public function __construct(private GameMap $map) {}

    public function start(int $seats, string $seed): Transition
    {
        if ($seats < Rules::MIN_SEATS || $seats > Rules::MAX_SEATS) {
            throw new InvalidArgumentException('A game needs '.Rules::MIN_SEATS.' to '.Rules::MAX_SEATS.' seats.');
        }

        if (count($this->map->trips) < $seats * Rules::TRIPS_OFFERED) {
            throw new InvalidArgumentException("The map has too few trips for {$seats} seats.");
        }

        $deck = Shuffler::shuffle($this->cards(), $seed, 0);
        $tripDeck = Shuffler::shuffle(array_values(array_map(fn (Trip $trip) => $trip->id, $this->map->trips)), $seed, 1);
        $turnOrder = Shuffler::shuffle(range(0, $seats - 1), $seed, 2);

        $seatStates = [];

        for ($seat = 0; $seat < $seats; $seat++) {
            $seatStates[] = new SeatState(
                cards: array_splice($deck, 0, Rules::STARTING_CARDS),
                offeredTrips: array_splice($tripDeck, 0, Rules::TRIPS_OFFERED),
            );
        }

        $state = new GameState(
            seed: $seed,
            shuffleCount: 3,
            phase: Phase::StartingTrips,
            activeSeat: null,
            turnOrder: $turnOrder,
            seats: $seatStates,
            deck: $deck,
            discard: [],
            faceUp: [],
            tripDeck: $tripDeck,
        );

        return $this->refillRow(new Transition($state, [
            new GameEvent('game_started', ['turnOrder' => $turnOrder], array_map(fn (SeatState $seat) => [
                'cards' => array_column($seat->cards, 'value'),
                'tripIds' => $seat->offeredTrips,
            ], $seatStates)),
        ]));
    }

    /**
     * @return list<Action> Empty when the seat may not act.
     */
    public function legalActions(GameState $state, int $seat): array
    {
        $seatState = $state->seats[$seat] ?? null;

        if ($seatState === null || ($state->phase !== Phase::StartingTrips && $state->activeSeat !== $seat)) {
            return [];
        }

        return match ($state->phase) {
            Phase::StartingTrips => $this->tripChoices($seatState->offeredTrips, Rules::STARTING_TRIPS_KEPT),
            Phase::ChooseAction => $this->turnActions($state, $seat),
            Phase::ChooseSecondCard => $this->cardDraws($state, firstCard: false),
            Phase::ChooseTrips => $this->tripChoices($seatState->offeredTrips, Rules::DRAWN_TRIPS_KEPT),
            Phase::Finished => [],
        };
    }

    /**
     * @throws IllegalAction
     */
    public function apply(GameState $state, int $seat, Action $action): Transition
    {
        // Loose comparison is safe because map IDs cannot look like numbers ("1" == "01"), so continue with the engine's own copy of the action.
        $action = array_find($this->legalActions($state, $seat), fn (Action $legal) => $legal == $action)
            ?? throw new IllegalAction("The action is not legal for seat {$seat} in phase {$state->phase->value}.");

        $transition = new Transition($state->with(
            consecutivePasses: $action instanceof Pass ? $state->consecutivePasses + 1 : 0,
        ));

        return match (true) {
            $action instanceof KeepTrips => $this->keepTrips($transition, $seat, $action),
            $action instanceof DrawFaceUp => $this->drawFaceUp($transition, $seat, $action),
            $action instanceof DrawBlind => $this->drawBlind($transition, $seat),
            $action instanceof ClaimRoute => $this->claimRoute($transition, $seat, $action),
            $action instanceof DrawTrips => $this->drawTrips($transition, $seat),
            $action instanceof Pass => $this->endTurn($transition->then($transition->state, new GameEvent('passed', ['seat' => $seat])), $seat),
            default => throw new LogicException('Unhandled action '.$action::class.'.'),
        };
    }

    /**
     * @return list<VehicleType>
     */
    private function cards(): array
    {
        $cards = array_fill(0, Rules::TAXIS, VehicleType::Taxi);

        foreach (VehicleType::routeTypes() as $type) {
            array_push($cards, ...array_fill(0, Rules::CARDS_PER_TYPE, $type));
        }

        return $cards;
    }

    /**
     * @param  list<string>  $offered
     * @return list<KeepTrips> Every selection with at least the minimum, or with all trips when fewer are offered.
     */
    private function tripChoices(array $offered, int $minimum): array
    {
        $selections = [[]];

        foreach ($offered as $tripId) {
            foreach ($selections as $selection) {
                $selections[] = [...$selection, $tripId];
            }
        }

        $minimum = max(1, min($minimum, count($offered)));
        $choices = [];

        foreach ($selections as $selection) {
            if (count($selection) >= $minimum) {
                $choices[] = new KeepTrips($selection);
            }
        }

        return $choices;
    }

    /**
     * @return list<Action>
     */
    private function turnActions(GameState $state, int $seat): array
    {
        $actions = [...$this->cardDraws($state, firstCard: true), ...$this->claims($state, $seat)];

        if ($state->tripDeck !== []) {
            $actions[] = new DrawTrips;
        }

        return $actions === [] ? [new Pass] : $actions;
    }

    /**
     * @return list<DrawFaceUp|DrawBlind>
     */
    private function cardDraws(GameState $state, bool $firstCard): array
    {
        $actions = [];

        foreach ($state->faceUp as $index => $card) {
            if ($firstCard || $card !== VehicleType::Taxi) {
                $actions[] = new DrawFaceUp($index);
            }
        }

        if ($state->deck !== [] || $state->discard !== []) {
            $actions[] = new DrawBlind;
        }

        return $actions;
    }

    /**
     * @return list<ClaimRoute>
     */
    private function claims(GameState $state, int $seat): array
    {
        $seatState = $state->seats[$seat];
        $claims = [];

        foreach (OpenRoutes::for($this->map, array_column($state->seats, 'claims'), $seat, $seatState->carsLeft) as $route) {
            array_push($claims, ...$this->payments($route, $seatState));
        }

        return $claims;
    }

    /**
     * @return list<ClaimRoute>
     */
    private function payments(Route $route, SeatState $seat): array
    {
        $taxis = $seat->count(VehicleType::Taxi);
        $payments = [];

        foreach ($route->type === null ? VehicleType::routeTypes() : [$route->type] as $type) {
            $fewestTaxis = max(0, $route->length - $seat->count($type));

            // Paying with taxis alone has no card type, so it is one separate payment below.
            for ($used = $fewestTaxis; $used <= min($taxis, $route->length - 1); $used++) {
                $payments[] = new ClaimRoute($route->id, $type, $used);
            }
        }

        if ($taxis >= $route->length) {
            $payments[] = new ClaimRoute($route->id, null, $route->length);
        }

        return $payments;
    }

    private function keepTrips(Transition $transition, int $seat, KeepTrips $action): Transition
    {
        $state = $transition->state;
        $seatState = $state->seats[$seat];
        $returned = array_values(array_diff($seatState->offeredTrips, $action->tripIds));

        $transition = $transition->then(
            $state->with(tripDeck: [...$state->tripDeck, ...$returned])
                ->withSeat($seat, offeredTrips: [], trips: [...$seatState->trips, ...$action->tripIds]),
            new GameEvent(
                'trips_kept',
                ['seat' => $seat, 'count' => count($action->tripIds)],
                [$seat => ['tripIds' => $action->tripIds]],
            ),
        );

        if ($state->phase === Phase::ChooseTrips) {
            return $this->endTurn($transition, $seat);
        }

        if ($transition->state->seatToAct() !== null) {
            return $transition;
        }

        return $transition->then($transition->state->with(phase: Phase::ChooseAction, activeSeat: $state->turnOrder[0]));
    }

    private function drawFaceUp(Transition $transition, int $seat, DrawFaceUp $action): Transition
    {
        $state = $transition->state;
        $row = $state->faceUp;
        $card = $row[$action->index];
        array_splice($row, $action->index, 1);

        $transition = $this->refillRow($transition->then(
            $state->with(faceUp: $row)->withSeat($seat, cards: [...$state->seats[$seat]->cards, $card]),
            new GameEvent('face_up_card_drawn', ['seat' => $seat, 'type' => $card->value]),
        ));

        return $card === VehicleType::Taxi
            ? $this->endTurn($transition, $seat)
            : $this->afterCard($transition, $seat);
    }

    private function drawBlind(Transition $transition, int $seat): Transition
    {
        $transition = $this->restockDeck($transition);
        $state = $transition->state;
        $card = $state->deck[0];

        return $this->afterCard($transition->then(
            $state->with(deck: array_slice($state->deck, 1))->withSeat($seat, cards: [...$state->seats[$seat]->cards, $card]),
            new GameEvent('blind_card_drawn', ['seat' => $seat], [$seat => ['type' => $card->value]]),
        ), $seat);
    }

    private function afterCard(Transition $transition, int $seat): Transition
    {
        $state = $transition->state;

        if ($state->phase === Phase::ChooseSecondCard || $this->cardDraws($state, firstCard: false) === []) {
            return $this->endTurn($transition, $seat);
        }

        return $transition->then($state->with(phase: Phase::ChooseSecondCard));
    }

    private function claimRoute(Transition $transition, int $seat, ClaimRoute $action): Transition
    {
        $state = $transition->state;
        $seatState = $state->seats[$seat];
        $length = $this->map->route($action->routeId)->length;
        $points = Rules::ROUTE_POINTS[$length];

        $spent = array_fill(0, $action->taxis, VehicleType::Taxi);

        if ($action->type !== null) {
            array_push($spent, ...array_fill(0, $length - $action->taxis, $action->type));
        }

        $cards = $seatState->cards;

        foreach ($spent as $card) {
            unset($cards[array_search($card, $cards, true)]);
        }

        return $this->endTurn($this->refillRow($transition->then(
            $state->with(discard: [...$state->discard, ...$spent])->withSeat(
                $seat,
                cards: array_values($cards),
                claims: [...$seatState->claims, $action],
                carsLeft: $seatState->carsLeft - $length,
                score: $seatState->score + $points,
            ),
            new GameEvent('route_claimed', [
                'seat' => $seat,
                'routeId' => $action->routeId,
                'type' => $action->type?->value,
                'taxis' => $action->taxis,
                'points' => $points,
            ]),
        )), $seat);
    }

    private function drawTrips(Transition $transition, int $seat): Transition
    {
        $state = $transition->state;
        $offered = array_slice($state->tripDeck, 0, Rules::TRIPS_OFFERED);

        return $transition->then(
            $state->with(phase: Phase::ChooseTrips, tripDeck: array_slice($state->tripDeck, Rules::TRIPS_OFFERED))
                ->withSeat($seat, offeredTrips: $offered),
            new GameEvent('trips_offered', ['seat' => $seat, 'count' => count($offered)], [$seat => ['tripIds' => $offered]]),
        );
    }

    /**
     * Fill the face-up row. A row with too many taxis is replaced once, and the new row stays whatever it holds.
     */
    private function refillRow(Transition $transition): Transition
    {
        $filled = $this->fillRow($transition, 'row_filled');
        $state = $filled->state;

        if ($filled === $transition || count(array_keys($state->faceUp, VehicleType::Taxi, true)) < Rules::FACE_UP_TAXI_LIMIT) {
            return $filled;
        }

        return $this->fillRow(
            $filled->then($state->with(faceUp: [], discard: [...$state->discard, ...$state->faceUp])),
            'row_replaced',
        );
    }

    /**
     * @return Transition The same instance when no card was added.
     */
    private function fillRow(Transition $transition, string $eventType): Transition
    {
        $filled = $transition;

        while (count($filled->state->faceUp) < Rules::FACE_UP_CARDS) {
            $filled = $this->restockDeck($filled);
            $state = $filled->state;

            if ($state->deck === []) {
                break;
            }

            $filled = $filled->then($state->with(
                deck: array_slice($state->deck, 1),
                faceUp: [...$state->faceUp, $state->deck[0]],
            ));
        }

        if ($filled === $transition) {
            return $transition;
        }

        return $filled->then(
            $filled->state,
            new GameEvent($eventType, ['faceUp' => array_column($filled->state->faceUp, 'value')]),
        );
    }

    /**
     * Shuffle the discard pile into the deck when the deck is empty.
     */
    private function restockDeck(Transition $transition): Transition
    {
        $state = $transition->state;

        if ($state->deck !== [] || $state->discard === []) {
            return $transition;
        }

        return $transition->then(
            $state->with(
                deck: Shuffler::shuffle($state->discard, $state->seed, $state->shuffleCount),
                discard: [],
                shuffleCount: $state->shuffleCount + 1,
            ),
            new GameEvent('deck_shuffled', ['count' => count($state->discard)]),
        );
    }

    private function endTurn(Transition $transition, int $seat): Transition
    {
        $state = $transition->state;
        $seatCount = count($state->seats);
        $turnsLeft = $state->turnsLeft === null ? null : $state->turnsLeft - 1;

        if ($turnsLeft === null && $state->seats[$seat]->carsLeft < Rules::LAST_ROUND_CARS) {
            $turnsLeft = $seatCount;
            $transition = $transition->then($state, new GameEvent('last_round_started', ['seat' => $seat]));
        }

        if ($turnsLeft === 0 || $state->consecutivePasses === $seatCount) {
            return $transition->then(
                $state->with(phase: Phase::Finished, activeSeat: null, turnsLeft: $turnsLeft),
                new GameEvent('game_finished'),
            );
        }

        $position = (int) array_search($seat, $state->turnOrder, true);

        return $transition->then($state->with(
            phase: Phase::ChooseAction,
            activeSeat: $state->turnOrder[($position + 1) % $seatCount],
            turnsLeft: $turnsLeft,
        ));
    }
}
