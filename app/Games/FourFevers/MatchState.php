<?php

namespace App\Games\FourFevers;

use App\Enums\BotLevel;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\TakeBack;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Bots\Reason;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Models\Game;
use App\Models\GameSeat;
use Carbon\CarbonImmutable;
use LogicException;

/**
 * A match between two saves. The platform stores the position, the declined questions and the earlier positions as a
 * plain array, which only this game reads, and for a room also who waits and the clock. Matches in play depend on the
 * names in it, and tests keep one that was saved by 1.7.0 and one by 1.12.0.
 */
final readonly class MatchState
{
    /**
     * @param  list<Question>  $declined  What got a no in this turn. A bot remembers nothing, so it would ask again and again.
     * @param  list<GameEvent>  $events  What has happened since the match was read, for SaveMatch to store.
     * @param  list<GameState>  $earlier  The position before each action of the turn that can be taken back, the last one last (R13.7).
     * @param  list<int>  $waits  The seats that have pressed "Wait" (R13.1). This and what follows is for rooms only.
     * @param  list<int>  $passes  The seats that have said "Do not play" since the position last changed.
     * @param  list<int>  $silent  The seats that let the time to press "Wait" run out in this turn of a bot.
     * @param  int|null  $botTurn  The seat of a person whose turn a bot finishes.
     * @param  int|null  $pauseVersion  The version in which the match last went on. Null when the version that comes will be it.
     * @param  list<string>|null  $forecastDraft  The order of a Forecast while it is being laid, for the others to see.
     * @param  Clock|null  $clock  Null at the start of a turn until the match is planned.
     */
    public function __construct(
        public GameState $position,
        public array $declined = [],
        public array $events = [],
        public array $earlier = [],
        public array $waits = [],
        public array $passes = [],
        public array $silent = [],
        public ?int $botTurn = null,
        public ?int $pauseVersion = null,
        public ?array $forecastDraft = null,
        public ?Clock $clock = null,
    ) {}

    public static function of(Game $game): self
    {
        $state = $game->state;

        return new self(
            GameState::fromArray($state['position']),
            array_map(Question::fromArray(...), array_values($state['declined'])),
            // A match that was saved before 1.9.0 has none.
            earlier: array_map(GameState::fromArray(...), array_values($state['earlier'] ?? [])),
            // Only a room has the rest.
            waits: $state['waits'] ?? [],
            passes: $state['passes'] ?? [],
            silent: $state['silent'] ?? [],
            botTurn: $state['botTurn'] ?? null,
            pauseVersion: $state['pauseVersion'] ?? null,
            forecastDraft: $state['forecastDraft'] ?? null,
            clock: isset($state['clock']) ? Clock::fromArray($state['clock'], $game->deadline_at) : null,
        );
    }

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    /**
     * Set the state of the match, and the deadline of a room. Save the match to store it.
     */
    public function put(Game $game): void
    {
        $game->state = [
            'position' => $this->position->toArray(),
            'declined' => array_map(fn (Question $question) => $question->toArray(), $this->declined),
            'earlier' => array_map(fn (GameState $position) => $position->toArray(), $this->earlier),
            ...$game->isRoom() ? [
                'waits' => $this->waits,
                'passes' => $this->passes,
                'silent' => $this->silent,
                'botTurn' => $this->botTurn,
                'pauseVersion' => $this->pauseVersion,
                'forecastDraft' => $this->forecastDraft,
                'clock' => $this->clock?->toArray(),
            ] : [],
        ];

        if ($game->isRoom()) {
            $game->deadline_at = $this->clock?->endsAt;
        }
    }

    /**
     * Get the level of every seat that a bot plays now: its own, or that of a takeover for the seat of a person.
     * Game::botLevels() gives a level that this game may not have.
     *
     * @return array<int, BotLevel> By seat.
     */
    public function botLevels(Game $game): array
    {
        return $game->seats
            ->mapWithKeys(fn (GameSeat $seat) => [
                $seat->seat => $seat->bot_level ?? ($seat->held_by_bot || $seat->seat === $this->botTurn ? LevelBots::TAKEOVER : null),
            ])
            ->filter()
            ->all();
    }

    /**
     * Get the people who can play an event in the turn of another now, in turn order from the seat with the turn.
     *
     * @param  array<int, BotLevel>  $bots
     * @return list<int>
     */
    public function holders(Engine $engine, array $bots): array
    {
        $activeSeat = $this->position->activeSeat;

        if ($this->position->seatToAct() !== $activeSeat) {
            return [];
        }

        $seatCount = count($this->position->seats);
        $others = array_map(fn (int $step) => ($activeSeat + $step) % $seatCount, range(1, $seatCount - 1));

        return array_values(array_filter(
            $others,
            fn (int $seat) => ! isset($bots[$seat]) && $engine->legalActions($this->position, $seat) !== [],
        ));
    }

    /**
     * List what a person can choose from: what the engine lists, and last to take back an action (R13.7). In a room
     * "Wait" and "Do not play" are not among them, see ChangePause.
     *
     * @param  array<int, BotLevel>|null  $bots  The seats that a bot plays in a room. Null for a solo match.
     * @return list<Action> Empty when the match does not wait for the seat.
     */
    public function personActions(Engine $engine, int $seat, ?array $bots = null): array
    {
        $actions = $bots === null ? $engine->personActions($this->position, $seat) : $this->roomActions($engine, $seat, $bots);
        // The seat with the turn has none while the match waits for another.
        $canTakeBack = $actions !== []
            && $this->earlier !== []
            && $this->position->activeSeat === $seat
            && $this->position->question === null
            && in_array($this->position->phase, [Phase::Actions, Phase::Draw], true);

        return $canTakeBack ? [...$actions, new TakeBack] : $actions;
    }

    /**
     * Go back to the position before the last action of the turn.
     */
    public function takenBack(): self
    {
        return $this->with(
            position: array_last($this->earlier) ?? throw new LogicException('There is no action to take back.'),
            declined: [],
            events: [...$this->events, new GameEvent('action_taken_back', ['seat' => $this->position->activeSeat])],
            earlier: array_slice($this->earlier, 0, -1),
            passes: [],
            pauseVersion: null,
        );
    }

    public function withoutWait(int $seat): self
    {
        return $this->with(waits: array_values(array_diff($this->waits, [$seat])));
    }

    /**
     * Carry out an action, and remember what can be taken back.
     *
     * @param  array<int, BotLevel>  $bots  The seats that a bot plays.
     * @param  Reason|null  $reason  Why a bot chose the action. The first event of the action tells it.
     *
     * @throws IllegalAction
     */
    public function play(Engine $engine, int $seat, Action $action, array $bots, ?Reason $reason = null): self
    {
        $transition = $engine->apply($this->position, $seat, $action);

        if ($reason !== null) {
            $first = $transition->events[0];
            $transition = new Transition($transition->state, [
                new GameEvent($first->type, [...$first->data, 'why' => $reason->toArray()]),
                ...array_slice($transition->events, 1),
            ]);
        }

        $next = $this->after($action, $transition);

        return $next->with(
            earlier: $this->earlierFor($next, $bots),
            waits: $action instanceof PlayEvent ? $next->withoutWait($seat)->waits : $next->waits,
        );
    }

    /**
     * Go on with what the engine made of the action. To ask or to say no leaves the position as it was.
     */
    public function after(Action $action, Transition $transition): self
    {
        $question = $this->position->question;
        $isNewTurn = $transition->state->activeSeat !== $this->position->activeSeat;
        $isNo = $action instanceof Answer && ! $action->isYes;
        // An event, an answer, the order of a Forecast and a discard come between the steps of the turn, so whoever
        // pressed "Wait" still waits for the next step.
        $movesTurnOn = ! ($action instanceof PlayEvent || $action instanceof Answer || $action instanceof OrderForecast || $action instanceof Discard);

        return $this->with(
            position: $transition->state,
            declined: match (true) {
                $isNewTurn => [],
                $question !== null && $isNo => [...$this->declined, $question],
                default => $this->declined,
            },
            events: [...$this->events, ...$transition->events],
            earlier: [],
            waits: $movesTurnOn ? [] : $this->waits,
            passes: $transition->state->question !== null || $isNo ? $this->passes : [],
            silent: $isNewTurn ? [] : $this->silent,
            botTurn: $isNewTurn ? null : $this->botTurn,
            pauseVersion: null,
            forecastDraft: null,
            clock: $isNewTurn ? null : $this->clock,
        );
    }

    /**
     * Get the match as a room is saved: a bot that is asked has said yes (R13.4), and the clock is for whom it now waits for.
     *
     * @param  array<int, BotLevel>  $bots
     * @param  int  $version  The version that it is saved as.
     */
    public function planned(Engine $engine, array $bots, int $version, CarbonImmutable $now): self
    {
        $question = $this->position->question;

        if ($question !== null && isset($bots[$question->askedSeat])) {
            return $this->play($engine, $question->askedSeat, new Answer(true), $bots)->planned($engine, $bots, $version, $now);
        }

        return $this->with(
            pauseVersion: $this->pauseVersion ?? $version,
            clock: Clock::next($this->clock, Waiting::for($this, $bots, $engine), $this->pauseVersion !== null, $now),
        );
    }

    /**
     * Leave out every question to a seat that has said no to this seat.
     *
     * @param  list<Action>  $actions
     * @return list<Action>
     */
    public function withoutDeclined(int $seat, array $actions): array
    {
        $refusingSeats = $this->refusingSeats($seat);

        return array_values(array_filter(
            $actions,
            fn (Action $action) => ! in_array(Engine::questionFor($seat, $action)?->askedSeat, $refusingSeats, true),
        ));
    }

    /**
     * Get the seats that have said no to this seat in this turn.
     *
     * @return list<int>
     */
    public function refusingSeats(int $seat): array
    {
        return array_values(array_unique(array_column(
            array_filter($this->declined, fn (Question $question) => $question->seat === $seat),
            'askedSeat',
        )));
    }

    /**
     * @param  array<int, BotLevel>  $bots
     * @return list<Action>
     */
    private function roomActions(Engine $engine, int $seat, array $bots): array
    {
        $waiting = Waiting::for($this, $bots, $engine);

        return match (true) {
            isset($bots[$seat]), $waiting->kind === WaitingKind::Event && $waiting->seat !== $seat => [],
            $this->position->seatToAct() === $seat => $engine->personActions($this->position, $seat),
            default => $engine->legalActions($this->position, $seat),
        };
    }

    /**
     * Get what can be taken back after an action, whoever made it, by the person whose turn it is (R13.7).
     *
     * @param  self  $next  The match after the action.
     * @param  array<int, BotLevel>  $bots
     * @return list<GameState>
     */
    private function earlierFor(self $next, array $bots): array
    {
        $isSameTurn = $next->position->activeSeat === $this->position->activeSeat && ! $next->position->isOver();
        $newEvents = array_slice($next->events, count($this->events));

        return match (true) {
            ! $isSameTurn, isset($bots[$this->position->activeSeat]) => [],
            array_any($newEvents, fn (GameEvent $event) => $event->type === 'event_played') => [],
            // A yes carries out what was asked for, and nothing had changed until then.
            $next->position->actionsLeft < $this->position->actionsLeft => [...$this->earlier, $this->position->with(question: null)],
            // A question, a no or a discard.
            $next->position->phase === $this->position->phase => $this->earlier,
            default => [],
        };
    }
}
