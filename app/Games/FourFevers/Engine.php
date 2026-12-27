<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\Link;
use App\Games\FourFevers\Map\Region;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;
use InvalidArgumentException;
use LogicException;

final readonly class Engine
{
    // The number of each shuffle at the start. Saved matches depend on them, see Shuffler.
    private const int FEVER_SHUFFLE = 0;

    private const int INFECTION_SHUFFLE = 1;

    private const int ROLE_SHUFFLE = 2;

    private const int PLAYER_CARD_SHUFFLE = 3;

    /** The first pile with an Epidemic card. Each pile after it has the next number. */
    private const int FIRST_PILE_SHUFFLE = 4;

    public function __construct(private CityMap $map) {}

    public function start(int $seats, Difficulty $difficulty, string $seed): Transition
    {
        if ($seats < Rules::MIN_SEATS || $seats > Rules::MAX_SEATS) {
            throw new InvalidArgumentException('A match needs '.Rules::MIN_SEATS.' to '.Rules::MAX_SEATS.' seats.');
        }

        $fevers = array_combine(array_column(Region::cases(), 'value'), Shuffler::shuffle(Fever::cases(), $seed, self::FEVER_SHUFFLE));
        $infectionDeck = Shuffler::shuffle(array_keys($this->map->cities), $seed, self::INFECTION_SHUFFLE);
        $roles = Shuffler::shuffle(Role::cases(), $seed, self::ROLE_SHUFFLE);
        $playerCards = Shuffler::shuffle([...array_keys($this->map->cities), ...array_column(Event::cases(), 'value')], $seed, self::PLAYER_CARD_SHUFFLE);

        $infectionDiscard = array_splice($infectionDeck, 0, count(Rules::STARTING_PIECES));
        $pieces = $infected = [];

        foreach ($infectionDiscard as $index => $cityId) {
            $fever = $fevers[$this->map->city($cityId)->region->value];
            $pieces[$cityId] = [$fever->value => Rules::STARTING_PIECES[$index]];
            $infected[] = ['cityId' => $cityId, 'pieces' => Rules::STARTING_PIECES[$index]];
        }

        $seatStates = [];

        for ($seat = 0; $seat < $seats; $seat++) {
            $seatStates[] = new SeatState(
                role: $roles[$seat],
                cityId: Rules::START_CITY,
                cards: array_splice($playerCards, 0, Rules::STARTING_CARDS[$seats]),
            );
        }

        $state = new GameState(
            seed: $seed,
            shuffleCount: self::FIRST_PILE_SHUFFLE + $difficulty->epidemicCards(),
            difficulty: $difficulty,
            fevers: $fevers,
            seats: $seatStates,
            activeSeat: $this->startingSeat($seatStates),
            playerDeck: $this->withEpidemicCards($playerCards, $difficulty->epidemicCards(), $seed),
            infectionDeck: $infectionDeck,
            infectionDiscard: $infectionDiscard,
            pieces: $pieces,
            stations: [Rules::START_CITY],
        );

        return new Transition($state, [
            new GameEvent('game_started', [
                'roles' => array_map(fn (SeatState $seat) => $seat->role->value, $seatStates),
                'hands' => array_column($seatStates, 'cards'),
                'fevers' => array_map(fn (Fever $fever) => $fever->value, $fevers),
                'infected' => $infected,
                'startingSeat' => $state->activeSeat,
            ]),
        ]);
    }

    /**
     * @return list<Action> Empty when the seat may not act.
     */
    public function legalActions(GameState $state, int $seat): array
    {
        if ($state->activeSeat !== $seat) {
            return [];
        }

        $from = $state->seats[$seat]->cityId;
        $cards = $state->seats[$seat]->cards;
        $actions = [];

        foreach ($this->map->neighboursOf($from) as $cityId) {
            $actions[] = new Move(MoveKind::DriveOrFerry, $cityId);
        }

        if (in_array($from, $state->stations, true)) {
            foreach (array_diff($state->stations, [$from]) as $cityId) {
                $actions[] = new Move(MoveKind::ShuttleFlight, $cityId);
            }
        }

        foreach (array_diff($cards, [$from]) as $card) {
            if (isset($this->map->cities[$card])) {
                $actions[] = new Move(MoveKind::DirectFlight, $card);
            }
        }

        if (in_array($from, $cards, true)) {
            foreach (array_diff(array_keys($this->map->cities), [$from]) as $cityId) {
                $actions[] = new Move(MoveKind::CharterFlight, $cityId);
            }
        }

        $actions[] = new Pass;

        return $actions;
    }

    /**
     * @throws IllegalAction
     */
    public function apply(GameState $state, int $seat, Action $action): Transition
    {
        // Loose comparison is safe because no city ID looks like a number ("1" == "01").
        $action = array_find($this->legalActions($state, $seat), fn (Action $legal) => $legal == $action)
            ?? throw new IllegalAction("The action is not legal for seat {$seat}.");

        return match (true) {
            $action instanceof Move => $this->move($state, $seat, $action),
            $action instanceof Pass => $this->endActions(new Transition($state, [
                new GameEvent('passed', ['seat' => $seat, 'actionsLeft' => $state->actionsLeft]),
            ])),
            default => throw new LogicException('Unhandled action '.$action::class.'.'),
        };
    }

    private function move(GameState $state, int $seat, Move $action): Transition
    {
        $seatState = $state->seats[$seat];
        $from = $seatState->cityId;
        $card = match ($action->kind) {
            MoveKind::DriveOrFerry, MoveKind::ShuttleFlight => null,
            MoveKind::DirectFlight => $action->cityId,
            MoveKind::CharterFlight => $from,
        };
        $link = $action->kind === MoveKind::DriveOrFerry
            ? array_find($this->map->linksOf($from), fn (Link $link) => $link->otherEnd($from) === $action->cityId)
            : null;

        if ($card !== null) {
            $state = $state->with(playerDiscard: [...$state->playerDiscard, $card])
                ->withSeat($seat, cards: array_values(array_diff($seatState->cards, [$card])));
        }

        $transition = new Transition(
            $state->with(actionsLeft: $state->actionsLeft - 1)->withSeat($seat, cityId: $action->cityId),
            [new GameEvent('pawn_moved', [
                'seat' => $seat,
                'from' => $from,
                'to' => $action->cityId,
                'kind' => $action->kind->value,
                'link' => $link?->kind->value,
                'card' => $card,
            ])],
        );

        return $transition->state->actionsLeft === 0 ? $this->endActions($transition) : $transition;
    }

    /**
     * Go from the actions to the next seat's turn. T49 draws cards and infects cities here (R4.1).
     */
    private function endActions(Transition $transition): Transition
    {
        $state = $transition->state;
        $nextSeat = ($state->activeSeat + 1) % count($state->seats);

        return $transition->then(
            $state->with(activeSeat: $nextSeat, actionsLeft: Rules::ACTIONS),
            new GameEvent('turn_started', ['seat' => $nextSeat]),
        );
    }

    /**
     * Get the seat with the largest population among the city cards in hand. No two populations are alike.
     *
     * @param  non-empty-list<SeatState>  $seats
     */
    private function startingSeat(array $seats): int
    {
        $largestBySeat = array_map(fn (SeatState $seat) => max(0, ...array_map(
            fn (string $card) => $this->map->cities[$card]->population ?? 0,
            $seat->cards,
        )), $seats);

        return (int) array_search(max($largestBySeat), $largestBySeat, true);
    }

    /**
     * Split the cards into one pile for each Epidemic card, shuffle one into each, and stack them with the smaller piles at the bottom.
     *
     * @param  list<string>  $cards
     * @return list<string>
     */
    private function withEpidemicCards(array $cards, int $epidemicCards, string $seed): array
    {
        $smallestPile = intdiv(count($cards), $epidemicCards);
        $largerPiles = count($cards) % $epidemicCards;
        $deck = [];

        for ($pile = 0; $pile < $epidemicCards; $pile++) {
            $pileCards = array_splice($cards, 0, $smallestPile + ($pile < $largerPiles ? 1 : 0));
            array_push($deck, ...Shuffler::shuffle([...$pileCards, Rules::EPIDEMIC_CARD], $seed, self::FIRST_PILE_SHUFFLE + $pile));
        }

        return $deck;
    }
}
