<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\Region;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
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

    private Movement $movement;

    private Roles $roles;

    private EventCards $eventCards;

    private Spread $spread;

    private CityActions $cityActions;

    public function __construct(#[WorldMap] private CityMap $map)
    {
        $this->movement = new Movement($map);
        $this->roles = new Roles($map, $this->movement);
        $this->eventCards = new EventCards($map, $this->movement);
        $this->spread = new Spread($map, $this->roles);
        $this->cityActions = new CityActions($map, $this->roles);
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
     * The first of these that fits decides who may act: a question, a Forecast, a hand over the limit, and then the turn.
     *
     * @return list<Action> Empty when the seat may not act. For a seat that must act, the last one is never an event.
     */
    public function legalActions(GameState $state, int $seat): array
    {
        if ($state->isOver() || ! isset($state->seats[$seat])) {
            return [];
        }

        if ($state->question !== null) {
            return $state->question->askedSeat === $seat ? [new Answer(true), new Answer(false)] : [];
        }

        if ($state->forecastSeat !== null) {
            return $state->forecastSeat === $seat ? $this->eventCards->orders($state) : [];
        }

        $seatOverHandLimit = $state->seatOverHandLimit();

        if ($seatOverHandLimit !== null && $seatOverHandLimit !== $seat) {
            return [];
        }

        $events = $this->eventCards->legalActions($state, $seat);

        return match (true) {
            $seatOverHandLimit === $seat => [...$events, ...array_map(fn (string $card) => new Discard($card), $state->seats[$seat]->cards)],
            $state->activeSeat !== $seat => $events,
            $state->phase === Phase::Actions => [
                ...$this->movement->legalMoves($state, $seat),
                ...$this->cityActions->legalActions($state, $seat),
                ...$this->roles->legalActions($state, $seat),
                ...$events,
                new Pass,
            ],
            default => [...$events, new GoOn],
        };
    }

    /**
     * List what a person can choose from. On the turn of another seat, an event comes with a way to let that turn go on,
     * which apply() refuses. The one order of a waiting Forecast stands for all of them, since six cards have 720.
     *
     * @return list<Action> Empty when the match does not wait for the seat.
     */
    public function personActions(GameState $state, int $seat): array
    {
        $actions = $this->legalActions($state, $seat);

        return match (true) {
            $actions === [] => [],
            $state->seatToAct() !== $seat => [...$actions, new GoOn],
            $actions[0] instanceof OrderForecast => array_slice($actions, 0, 1),
            default => $actions,
        };
    }

    /**
     * Get the city card that a move by the seat costs.
     */
    public function cardFor(GameState $state, int $seat, Move $action): ?string
    {
        return $this->movement->cardFor($state, $seat, $action);
    }

    /**
     * @throws IllegalAction
     */
    public function apply(GameState $state, int $seat, Action $action): Transition
    {
        $action = array_find($this->legalActions($state, $seat), fn (Action $legal) => self::isSame($legal, $action))
            ?? throw new IllegalAction("The action is not legal for seat {$seat}.");

        $question = self::questionFor($seat, $action);

        return $this->withClearing($question === null ? $this->carryOut($state, $seat, $action) : $this->ask($state, $question));
    }

    /**
     * Get the position after an action that legalActions() has listed, with a yes to any question. It does not look the
     * action up again as apply() does, so it is for a bot that tries many.
     */
    public function outcomeOf(GameState $state, int $seat, Action $action): GameState
    {
        return $this->withClearing($this->carryOut($state, $seat, $action))->state;
    }

    /**
     * A loose comparison would take the own pawn (null) for that of seat 0.
     */
    public static function isSame(Action $legal, Action $action): bool
    {
        return $legal::class === $action::class && get_object_vars($legal) === get_object_vars($action);
    }

    /**
     * Get what another player must agree to before the action is carried out (R13.4).
     */
    public static function questionFor(int $seat, Action $action): ?Question
    {
        return match (true) {
            $action instanceof ShareKnowledge => new Question($seat, $action->giver === $seat ? $action->receiver : $action->giver, $action),
            ($action instanceof Move || $action instanceof PlayEvent) && $action->pawn !== null => new Question($seat, $action->pawn, $action),
            default => null,
        };
    }

    private function withClearing(Transition $transition): Transition
    {
        return $transition->state->isOver() ? $transition : $this->roles->clearCured($transition);
    }

    private function ask(GameState $state, Question $question): Transition
    {
        $seats = ['seat' => $question->seat, 'askedSeat' => $question->askedSeat];
        $action = $question->action;

        if ($action instanceof ShareKnowledge) {
            $event = new GameEvent('share_asked', [...$seats, ...get_object_vars($action)]);
        } else {
            $move = $action instanceof PlayEvent ? $this->eventCards->airliftMove($action) : $action;
            $event = new GameEvent('move_asked', [
                ...$seats,
                'kind' => $move->kind->value,
                'cityId' => $move->cityId,
                'card' => $this->movement->cardFor($state, $question->seat, $move),
            ]);
        }

        return new Transition($state->with(question: $question), [$event]);
    }

    /**
     * Nothing was spent when the question was asked, so after a no the turn goes on as before.
     */
    private function answer(GameState $state, int $seat, Answer $answer): Transition
    {
        $question = $state->question;
        $state = $state->with(question: null);

        return $answer->isYes
            ? $this->carryOut($state, $question->seat, $question->action)
            : new Transition($state, [new GameEvent($question->action instanceof ShareKnowledge ? 'share_refused' : 'move_refused', ['seat' => $seat])]);
    }

    private function carryOut(GameState $state, int $seat, Action $action): Transition
    {
        return match (true) {
            $action instanceof Move => $this->movement->move($state, $seat, $action),
            $action instanceof Pass => new Transition($state->with(actionsLeft: 0, phase: Phase::Draw), [
                new GameEvent('passed', ['seat' => $seat, 'actionsLeft' => $state->actionsLeft]),
            ]),
            $action instanceof BuildStation => $this->cityActions->buildStation($state, $seat, $action),
            $action instanceof Treat => $this->cityActions->treat($state, $seat, $action),
            $action instanceof ShareKnowledge => $this->cityActions->share($state, $action),
            $action instanceof FindCure => $this->cityActions->findCure($state, $seat, $action),
            $action instanceof FetchEvent => $this->roles->fetchEvent($state, $seat, $action),
            $action instanceof PlayEvent => $this->eventCards->play($state, $seat, $action),
            $action instanceof OrderForecast => $this->eventCards->order($state, $seat, $action),
            $action instanceof Discard => $this->discard($state, $seat, $action),
            $action instanceof Answer => $this->answer($state, $seat, $action),
            $action instanceof GoOn => $this->goOn($state),
            default => throw new LogicException('Unhandled action '.$action::class.'.'),
        };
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
            Phase::Spread => $this->startSpread($state),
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
                // Resilient Population may have taken the only card.
                knownLayers: array_values(array_filter([count($state->infectionDiscard), ...$state->knownLayers])),
                phase: $state->epidemicsLeft > 0 ? Phase::SecondEpidemic : Phase::Spread,
            ),
            [new GameEvent('infection_shuffled', ['cards' => count($state->infectionDiscard)])],
        );
    }

    /**
     * Begin the infection step, or skip it for One Quiet Night (R10.7).
     */
    private function startSpread(GameState $state): Transition
    {
        if ($state->quietNights === 0) {
            return new Transition(
                $state->with(phase: Phase::InfectionCard, infectionCardsLeft: $state->infectionRate()),
                [new GameEvent('spread_started', ['cards' => $state->infectionRate()])],
            );
        }

        $state = $state->with(quietNights: $state->quietNights - 1);

        return $this->startNextTurn(new Transition($state, [new GameEvent('spread_skipped', ['quietNights' => $state->quietNights])]));
    }

    /**
     * Turn one infection card. After the last one it is the next seat's turn.
     */
    private function turnInfectionCard(GameState $state): Transition
    {
        $transition = $this->spread->turnCard(new Transition($state->with(infectionCardsLeft: $state->infectionCardsLeft - 1)));
        $state = $transition->state;

        return $state->loss !== null || $state->infectionCardsLeft > 0 ? $transition : $this->startNextTurn($transition);
    }

    private function startNextTurn(Transition $transition): Transition
    {
        $state = $transition->state;
        $nextSeat = ($state->activeSeat + 1) % count($state->seats);

        return $transition->then(
            $state->with(activeSeat: $nextSeat, actionsLeft: Rules::ACTIONS, phase: Phase::Actions, isStationFlightUsed: false),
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
