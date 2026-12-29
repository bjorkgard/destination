<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\TakeBack;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Models\Game;
use LogicException;

/**
 * A match between two saves. The platform stores the position, the declined questions and the earlier positions as a
 * plain array, which only this game reads. Matches in play depend on the names in it, and a test keeps one that was
 * saved by 1.7.0.
 */
final readonly class MatchState
{
    /**
     * @param  list<Question>  $declined  What got a no since the position last changed. A bot remembers nothing, so it would ask again forever.
     * @param  list<GameEvent>  $events  What has happened since the match was read, for SaveMatch to store.
     * @param  list<GameState>  $earlier  The position before each action of the turn that can be taken back, the last one last (R13.7).
     */
    public function __construct(
        public GameState $position,
        public array $declined = [],
        public array $events = [],
        public array $earlier = [],
    ) {}

    public static function of(Game $game): self
    {
        return new self(
            GameState::fromArray($game->state['position']),
            array_map(Question::fromArray(...), array_values($game->state['declined'])),
            // A match that was saved before 1.9.0 has none.
            earlier: array_map(GameState::fromArray(...), array_values($game->state['earlier'] ?? [])),
        );
    }

    /**
     * Set the state of the match. Save the match to store it.
     */
    public function put(Game $game): void
    {
        $game->state = [
            'position' => $this->position->toArray(),
            'declined' => array_map(fn (Question $question) => $question->toArray(), $this->declined),
            'earlier' => array_map(fn (GameState $position) => $position->toArray(), $this->earlier),
        ];
    }

    /**
     * List what a person can choose from: what the engine lists, and last to take back an action (R13.7).
     *
     * @return list<Action> Empty when the match does not wait for the seat.
     */
    public function personActions(Engine $engine, int $seat): array
    {
        $actions = $engine->personActions($this->position, $seat);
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
        return new self(
            array_last($this->earlier) ?? throw new LogicException('There is no action to take back.'),
            events: [...$this->events, new GameEvent('action_taken_back', ['seat' => $this->position->activeSeat])],
            earlier: array_slice($this->earlier, 0, -1),
        );
    }

    /**
     * Remember what can be taken back after the action of a person, and what the bots did because of it (R13.7).
     *
     * @param  self  $before  The match when the person chose the action.
     */
    public function withEarlierOf(self $before, int $seat, Action $action): self
    {
        $isSameTurn = $before->position->activeSeat === $seat && $this->position->activeSeat === $seat && ! $this->position->isOver();

        return new self($this->position, $this->declined, $this->events, match (true) {
            // First, since a bot can play one instead of discarding the card that it got.
            ! $isSameTurn, array_any($this->events, fn (GameEvent $event) => $event->type === 'event_played') => [],
            $this->position->actionsLeft < $before->position->actionsLeft => [...$before->earlier, $before->position],
            $action instanceof Discard => $before->earlier,
            default => [],
        });
    }

    /**
     * Go on with what the engine made of the action. To ask or to say no leaves the position as it was.
     */
    public function after(Action $action, Transition $transition): self
    {
        $question = $this->position->question;

        return new self(
            $transition->state,
            match (true) {
                $transition->state->question !== null => $this->declined,
                $question !== null && $action instanceof Answer && ! $action->isYes => [...$this->declined, $question],
                default => [],
            },
            [...$this->events, ...$transition->events],
        );
    }

    /**
     * Leave out what the seat has asked for and got a no to.
     *
     * @param  list<Action>  $actions
     * @return list<Action>
     */
    public function withoutDeclined(int $seat, array $actions): array
    {
        return array_values(array_filter($actions, fn (Action $action) => ! array_any(
            $this->declined,
            fn (Question $question) => $question->seat === $seat && Engine::isSame($question->action, $action),
        )));
    }
}
