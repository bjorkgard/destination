<?php

namespace App\Games\FourFevers\State;

use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\MoveKind;
use InvalidArgumentException;

/**
 * An action that waits for the yes of another player (R13.4).
 */
final readonly class Question
{
    /**
     * @param  int  $seat  Asks, and carries out the action after a yes.
     */
    public function __construct(
        public int $seat,
        public int $askedSeat,
        public ShareKnowledge|Move|PlayEvent $action,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'seat' => $this->seat,
            'askedSeat' => $this->askedSeat,
            ...match (true) {
                $this->action instanceof ShareKnowledge => ['type' => 'share', 'action' => get_object_vars($this->action)],
                $this->action instanceof Move => ['type' => 'move', 'action' => [...get_object_vars($this->action), 'kind' => $this->action->kind->value]],
                $this->action instanceof PlayEvent => ['type' => 'event', 'action' => [...get_object_vars($this->action), 'event' => $this->action->event->value]],
            },
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        $action = $data['action'];

        return new self($data['seat'], $data['askedSeat'], match ($data['type']) {
            'share' => new ShareKnowledge(...$action),
            'move' => new Move(...[...$action, 'kind' => MoveKind::from($action['kind'])]),
            'event' => new PlayEvent(...[...$action, 'event' => Event::from($action['event'])]),
            default => throw new InvalidArgumentException("Unknown question \"{$data['type']}\"."),
        });
    }
}
