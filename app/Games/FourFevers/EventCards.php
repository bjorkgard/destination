<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;

/**
 * Lists and carries out the five events (R10), and the order of a Forecast.
 */
final readonly class EventCards
{
    public function __construct(
        private CityMap $map,
        private Movement $movement,
    ) {}

    /**
     * List what the seat can play now, from the hand and the role card.
     *
     * @return list<PlayEvent>
     */
    public function legalActions(GameState $state, int $seat): array
    {
        $holder = $state->seats[$seat];
        $actions = [];

        foreach ([...Event::among($holder->cards), ...array_filter([$holder->storedEvent])] as $event) {
            // Between Infect and Intensify there is a pause for one event only (R13.1).
            if ($state->phase !== Phase::Intensify || $event === Event::ResilientPopulation) {
                array_push($actions, ...$this->waysToPlay($state, $seat, $event));
            }
        }

        return $actions;
    }

    public function play(GameState $state, int $seat, PlayEvent $action): Transition
    {
        $isStored = $state->seats[$seat]->storedEvent === $action->event;
        $transition = new Transition(
            $isStored ? $state->withSeat($seat, storedEvent: null) : $state->withDiscarded($seat, [$action->event->value]),
            [new GameEvent('event_played', ['seat' => $seat, 'event' => $action->event->value, 'leftMatch' => $isStored])],
        );
        $state = $transition->state;

        return match ($action->event) {
            Event::Airlift => $transition->and($this->movement->move($state, $seat, $this->airliftMove($action))),
            Event::Forecast => $transition->then(
                $state->with(forecastSeat: $seat),
                new GameEvent('forecast_shown', ['seat' => $seat, 'cards' => $this->topCards($state)]),
            ),
            Event::GovernmentGrant => $transition->then(
                $state->withStation($action->cityId, $action->movedFrom),
                new GameEvent('station_built', ['seat' => $seat, 'cityId' => $action->cityId, 'movedFrom' => $action->movedFrom, 'card' => null]),
            ),
            Event::OneQuietNight => $transition->then($state->with(quietNights: $state->quietNights + 1)),
            Event::ResilientPopulation => $transition->then(
                $state->with(infectionDiscard: array_values(array_diff($state->infectionDiscard, [$action->cityId]))),
                new GameEvent('infection_card_removed', ['seat' => $seat, 'cityId' => $action->cityId]),
            ),
        };
    }

    /**
     * Get the move of an Airlift.
     */
    public function airliftMove(PlayEvent $action): Move
    {
        return new Move(MoveKind::Airlift, $action->cityId, $action->pawn);
    }

    /**
     * List every order of the cards that a Forecast shows. The first leaves them as they are.
     *
     * @return non-empty-list<OrderForecast>
     */
    public function orders(GameState $state): array
    {
        return array_map(fn (array $cards) => new OrderForecast($cards), $this->permutationsOf($this->topCards($state)));
    }

    public function order(GameState $state, int $seat, OrderForecast $action): Transition
    {
        return new Transition(
            $state->with(
                forecastSeat: null,
                infectionDeck: [...$action->cards, ...array_slice($state->infectionDeck, count($action->cards))],
                // Everyone has seen the order, so each card is a layer of its own.
                knownLayers: [...array_fill(0, count($action->cards), 1), ...$state->layersBelow(count($action->cards))],
            ),
            [new GameEvent('forecast_ordered', ['seat' => $seat, 'cards' => $action->cards])],
        );
    }

    /**
     * @return list<PlayEvent>
     */
    private function waysToPlay(GameState $state, int $seat, Event $event): array
    {
        return match ($event) {
            Event::Airlift => $this->airlifts($state, $seat),
            Event::Forecast, Event::OneQuietNight => [new PlayEvent($event)],
            Event::GovernmentGrant => $this->grants($state),
            Event::ResilientPopulation => array_map(fn (string $cityId) => new PlayEvent($event, cityId: $cityId), $state->infectionDiscard),
        };
    }

    /**
     * @return list<PlayEvent>
     */
    private function airlifts(GameState $state, int $seat): array
    {
        $actions = [];

        foreach ($state->seats as $owner => $other) {
            foreach ($this->map->citiesExcept($other->cityId) as $cityId) {
                $actions[] = new PlayEvent(Event::Airlift, $owner === $seat ? null : $owner, $cityId);
            }
        }

        return $actions;
    }

    /**
     * @return list<PlayEvent>
     */
    private function grants(GameState $state): array
    {
        $actions = [];

        foreach ($this->map->citiesExcept(...$state->stations) as $cityId) {
            foreach ($state->stationsToMove() as $movedFrom) {
                $actions[] = new PlayEvent(Event::GovernmentGrant, cityId: $cityId, movedFrom: $movedFrom);
            }
        }

        return $actions;
    }

    /**
     * @return list<string>
     */
    private function topCards(GameState $state): array
    {
        return array_slice($state->infectionDeck, 0, Rules::CARDS_IN_FORECAST);
    }

    /**
     * @param  list<string>  $cards
     * @return non-empty-list<list<string>>
     */
    private function permutationsOf(array $cards): array
    {
        if ($cards === []) {
            return [[]];
        }

        $orders = [];

        foreach ($cards as $card) {
            foreach ($this->permutationsOf(array_values(array_diff($cards, [$card]))) as $others) {
                $orders[] = [$card, ...$others];
            }
        }

        return $orders;
    }
}
