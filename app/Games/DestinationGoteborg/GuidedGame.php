<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Map\Trip;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Games\DestinationGoteborg\VehicleType as Card;

/**
 * The short game of the guide: a fixed deal and fixed moves for the person (seat 0) and two bots, played by the real
 * engine. Nothing is stored.
 */
final readonly class GuidedGame
{
    public const int PERSON = 0;

    /** The cards that the deck deals first: the refill of the row, the person's draw, the next refill and the bot's draw. */
    private const array DECK_TOP = [Card::Line4, Card::Line8, Card::Line2, Card::Bike];

    public function __construct(
        private Engine $engine,
        private GameMap $map,
    ) {}

    /**
     * The deal, after which the bots keep their starting trips at once, as in a real game.
     */
    public function start(): Transition
    {
        $seats = [
            new SeatState([Card::Line5, Card::Line5, Card::Line1, Card::Taxi], ['t02', 't05', 't32']),
            new SeatState([Card::Line5, Card::Line3, Card::Line4, Card::Line8], ['t04', 't15', 't22']),
            new SeatState([Card::Line2, Card::Ferry, Card::Bike, Card::Taxi], ['t06', 't09', 't13']),
        ];
        $faceUp = [Card::Line3, Card::Line5, Card::Taxi, Card::Ferry, Card::Bike];

        $dealt = [...$faceUp, ...self::DECK_TOP, ...array_merge(...array_column($seats, 'cards'))];
        $offered = array_merge(...array_column($seats, 'offeredTrips'));

        $state = new GameState(
            seed: 'guide',
            shuffleCount: 3,
            phase: Phase::StartingTrips,
            activeSeat: null,
            turnOrder: [0, 1, 2],
            seats: $seats,
            deck: [...self::DECK_TOP, ...Shuffler::shuffle($this->without($this->cards(), $dealt), 'guide', 0)],
            discard: [],
            faceUp: $faceUp,
            tripDeck: array_values(array_diff(array_map(fn (Trip $trip) => $trip->id, array_values($this->map->trips)), $offered)),
        );

        return $this->applyAll(new Transition($state, [
            new GameEvent('game_started', ['turnOrder' => $state->turnOrder], array_map(fn (SeatState $seat) => [
                'cards' => array_column($seat->cards, 'value'),
                'tripIds' => $seat->offeredTrips,
            ], $seats)),
            new GameEvent('row_filled', ['faceUp' => array_column($faceUp, 'value')]),
        ]), [[1, new KeepTrips(['t15', 't22'])], [2, new KeepTrips(['t06', 't09'])]]);
    }

    /**
     * Play the script from the start.
     *
     * @return array<int, list<Transition>> By the step that waits for the person's move: that move, then each bot action.
     *                                      Each transition holds the events of its own action only.
     *
     * @throws IllegalAction When the engine no longer allows a scripted action.
     */
    public function play(): array
    {
        $state = $this->start()->state;
        $steps = [];

        foreach ($this->script() as $step => $actions) {
            foreach ($actions as [$seat, $action]) {
                $transition = $this->engine->apply($state, $seat, $action);
                $steps[$step][] = $transition;
                $state = $transition->state;
            }
        }

        return $steps;
    }

    /**
     * Get the person's action for each step that waits for one, with the bot actions that follow it.
     *
     * @return array<int, non-empty-list<array{int, Action}>>
     */
    public function script(): array
    {
        return [
            2 => [[self::PERSON, new KeepTrips(['t02', 't05'])]],
            3 => [[self::PERSON, new DrawFaceUp(1)]],
            4 => [
                [self::PERSON, new DrawBlind],
                [1, new ClaimRoute('korsvagen-sankt-sigfrids-plan', Card::Line5, 0)],
                // The row closes up and refills at its end, so the ferry is at index 2 by now.
                [2, new DrawFaceUp(2)],
                [2, new DrawBlind],
            ],
            5 => [
                [self::PERSON, new ClaimRoute('hjalmar-brantingsplatsen-brunnsparken-a', Card::Line5, 0)],
                [1, new ClaimRoute('mariaplan-klippan', Card::Line3, 0)],
                [2, new DrawTrips],
                [2, new KeepTrips(['t01'])],
            ],
            6 => [[self::PERSON, new ClaimRoute('jarntorget-brunnsparken-a', Card::Line1, 1)]],
        ];
    }

    /**
     * Every card of the game, as the engine deals them.
     *
     * @return list<Card>
     */
    private function cards(): array
    {
        $cards = array_fill(0, Rules::TAXIS, Card::Taxi);

        foreach (Card::routeTypes() as $type) {
            array_push($cards, ...array_fill(0, Rules::CARDS_PER_TYPE, $type));
        }

        return $cards;
    }

    /**
     * @param  list<Card>  $cards
     * @param  list<Card>  $taken  Each one removes one card.
     * @return list<Card>
     */
    private function without(array $cards, array $taken): array
    {
        foreach ($taken as $card) {
            unset($cards[array_search($card, $cards, true)]);
        }

        return array_values($cards);
    }

    /**
     * @param  list<array{int, Action}>  $actions
     */
    private function applyAll(Transition $transition, array $actions): Transition
    {
        foreach ($actions as [$seat, $action]) {
            $next = $this->engine->apply($transition->state, $seat, $action);
            $transition = $transition->then($next->state, ...$next->events);
        }

        return $transition;
    }
}
