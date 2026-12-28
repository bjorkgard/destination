<?php

namespace App\Games\FourFevers\State;

use App\Games\FourFevers\Event;
use App\Games\FourFevers\Role;

final readonly class SeatState
{
    /**
     * @param  string  $cityId  Where the pawn stands.
     * @param  list<string>  $cards  City IDs and event values.
     * @param  Event|null  $storedEvent  The event on the role card. It is not in the hand, so it never counts towards the limit (R11.1).
     */
    public function __construct(
        public Role $role,
        public string $cityId,
        public array $cards,
        public ?Event $storedEvent = null,
    ) {}

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [...get_object_vars($this), 'role' => $this->role->value, 'storedEvent' => $this->storedEvent?->value];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(...[
            ...$data,
            'role' => Role::from($data['role']),
            'storedEvent' => $data['storedEvent'] === null ? null : Event::from($data['storedEvent']),
        ]);
    }
}
