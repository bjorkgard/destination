<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Models\Game;

/**
 * A match between two saves. The platform stores the position and the declined questions as a plain array, which only
 * this game reads. Matches in play depend on the names in it, and a test keeps one that was saved by 1.7.0.
 */
final readonly class MatchState
{
    /**
     * @param  list<Question>  $declined  What got a no since the position last changed. A bot remembers nothing, so it would ask again forever.
     * @param  list<GameEvent>  $events  What has happened since the match was read, for SaveMatch to store.
     */
    public function __construct(
        public GameState $position,
        public array $declined = [],
        public array $events = [],
    ) {}

    public static function of(Game $game): self
    {
        return new self(
            GameState::fromArray($game->state['position']),
            array_map(Question::fromArray(...), array_values($game->state['declined'])),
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
        ];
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
