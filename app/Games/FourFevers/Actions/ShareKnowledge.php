<?php

namespace App\Games\FourFevers\Actions;

/**
 * Ask another player in the city to give or take a card. Nothing is spent until there is a yes (R13.4).
 */
final readonly class ShareKnowledge implements Action
{
    public function __construct(
        public string $card,
        public int $giver,
        public int $receiver,
    ) {}
}
