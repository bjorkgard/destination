<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Event;

/**
 * Take an event from the player discard pile and put it on the role card.
 */
final readonly class FetchEvent implements Action
{
    public function __construct(public Event $event) {}
}
