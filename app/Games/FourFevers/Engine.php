<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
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

    private Spread $spread;

    private CityActions $cityActions;

    public function __construct(private CityMap $map)
    {
        $this->spread = new Spread($map);
        $this->cityActions = new CityActions($map);
    }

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
        if ($state->loss !== null || $state->isWon()) {
            return [];
        }

        $seatOverHandLimit = $state->seatOverHandLimit();

        if ($seatOverHandLimit !== null) {
            return $seatOverHandLimit === $seat
                ? array_map(fn (string $card) => new Discard($card), $state->seats[$seat]->cards)
                : [];
        }

        if ($state->question !== null) {
            return $state->askedSeat() === $seat ? [new Answer(true), new Answer(false)] : [];
        }

        if ($state->activeSeat !== $seat) {
            return [];
        }

        return $state->phase === Phase::Actions ? $this->turnActions($state, $seat) : [new GoOn];
    }

    /**
     * @return non-empty-list<Action>
     */
    private function turnActions(GameState $state, int $seat): array
    {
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

        return [...$actions, ...$this->cityActions->legalActions($state, $seat), new Pass];
    }

    /**
     * @throws IllegalAction
     */
    public function apply(GameState $state, int $seat, Action $action): Transition
    {
        // Loose comparison is safe because no city ID or card looks like a number ("1" == "01").
        $action = array_find($this->legalActions($state, $seat), fn (Action $legal) => $legal == $action)
            ?? throw new IllegalAction("The action is not legal for seat {$seat}.");

        return match (true) {
            $action instanceof Move => $this->move($state, $seat, $action),
            $action instanceof Pass => new Transition($state->with(actionsLeft: 0, phase: Phase::Draw), [
                new GameEvent('passed', ['seat' => $seat, 'actionsLeft' => $state->actionsLeft]),
            ]),
            $action instanceof BuildStation => $this->cityActions->buildStation($state, $seat, $action),
            $action instanceof Treat => $this->cityActions->treat($state, $seat, $action),
            $action instanceof ShareKnowledge => $this->cityActions->askToShare($state, $seat, $action),
            $action instanceof Answer => $this->cityActions->answer($state, $seat, $action),
            $action instanceof FindCure => $this->cityActions->findCure($state, $seat, $action),
            $action instanceof Discard => $this->discard($state, $seat, $action),
            $action instanceof GoOn => $this->goOn($state),
            default => throw new LogicException('Unhandled action '.$action::class.'.'),
        };
    }

    private function move(GameState $state, int $seat, Move $action): Transition
    {
        $from = $state->seats[$seat]->cityId;
        $card = match ($action->kind) {
            MoveKind::DriveOrFerry, MoveKind::ShuttleFlight => null,
            MoveKind::DirectFlight => $action->cityId,
            MoveKind::CharterFlight => $from,
        };
        $link = $action->kind === MoveKind::DriveOrFerry
            ? array_find($this->map->linksOf($from), fn (Link $link) => $link->otherEnd($from) === $action->cityId)
            : null;

        return new Transition(
            $state->withDiscarded($seat, $card === null ? [] : [$card])
                ->withSeat($seat, cityId: $action->cityId)
                ->spendAction(),
            [new GameEvent('pawn_moved', [
                'seat' => $seat,
                'from' => $from,
                'to' => $action->cityId,
                'kind' => $action->kind->value,
                'link' => $link?->kind->value,
                'card' => $card,
            ])],
        );
    }

    private function discard(GameState $state, int $seat, Discard $action): Transition
    {
        return new Transition(
            $state->withDiscarded($seat, [$action->card]),
            [new GameEvent('card_discarded', ['seat' => $seat, 'card' => $action->card])],
        );
    }

    private function goOn(GameState $state): Transition
    {
        return match ($state->phase) {
            Phase::Draw => $this->draw($state),
            Phase::Intensify => $this->intensify($state),
            Phase::SecondEpidemic => $this->startEpidemic(new Transition($state)),
            Phase::Spread => new Transition(
                $state->with(phase: Phase::InfectionCard, infectionCardsLeft: $state->infectionRate()),
                [new GameEvent('spread_started', ['cards' => $state->infectionRate()])],
            ),
            Phase::InfectionCard => $this->turnInfectionCard($state),
            Phase::Actions => throw new LogicException('There is no pause to leave during the actions.'),
        };
    }

    private function draw(GameState $state): Transition
    {
        $seat = $state->activeSeat;
        $cards = array_slice($state->playerDeck, 0, Rules::CARDS_PER_DRAW);

        if (count($cards) < Rules::CARDS_PER_DRAW) {
            return (new Transition($state))->lose(Loss::PlayerCards, ['seat' => $seat, 'cardsLeft' => count($cards)]);
        }

        $cardsForHand = array_values(array_diff($cards, [Rules::EPIDEMIC_CARD]));
        $epidemics = count($cards) - count($cardsForHand);
        $state = $state
            ->with(playerDeck: array_slice($state->playerDeck, Rules::CARDS_PER_DRAW), epidemicsLeft: $epidemics)
            ->withSeat($seat, cards: [...$state->seats[$seat]->cards, ...$cardsForHand]);
        $event = new GameEvent('cards_drawn', ['seat' => $seat, 'cards' => $cards]);

        return $epidemics === 0
            ? new Transition($state->with(phase: Phase::Spread), [$event])
            : $this->startEpidemic(new Transition($state, [$event]));
    }

    /**
     * Carry out Increase and Infect (R7.1, R7.2), up to the pause before Intensify.
     */
    private function startEpidemic(Transition $transition): Transition
    {
        $state = $transition->state;
        $state = $state->with(epidemicsLeft: $state->epidemicsLeft - 1, infectionStep: $state->infectionStep + 1);

        $transition = $this->spread->turnCard($transition->then($state, new GameEvent('rate_increased', [
            'step' => $state->infectionStep,
            'rate' => $state->infectionRate(),
        ])), epidemic: true);

        return $transition->state->loss === null
            ? $transition->then($transition->state->with(phase: Phase::Intensify))
            : $transition;
    }

    private function intensify(GameState $state): Transition
    {
        return new Transition(
            $state->with(
                shuffleCount: $state->shuffleCount + 1,
                infectionDeck: [...Shuffler::shuffle($state->infectionDiscard, $state->seed, $state->shuffleCount), ...$state->infectionDeck],
                infectionDiscard: [],
                phase: $state->epidemicsLeft > 0 ? Phase::SecondEpidemic : Phase::Spread,
            ),
            [new GameEvent('infection_shuffled', ['cards' => count($state->infectionDiscard)])],
        );
    }

    /**
     * Turn one infection card. After the last one it is the next seat's turn.
     */
    private function turnInfectionCard(GameState $state): Transition
    {
        $transition = $this->spread->turnCard(new Transition($state->with(infectionCardsLeft: $state->infectionCardsLeft - 1)));
        $state = $transition->state;

        if ($state->loss !== null || $state->infectionCardsLeft > 0) {
            return $transition;
        }

        $nextSeat = ($state->activeSeat + 1) % count($state->seats);

        return $transition->then(
            $state->with(activeSeat: $nextSeat, actionsLeft: Rules::ACTIONS, phase: Phase::Actions),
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
