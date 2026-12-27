<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Tells the browsers that the chat of a match has news. Anyone may listen to a public game, so it holds nothing at all.
 * Each browser then fetches the messages over its own seat. A failure is reported and never stops the message.
 */
final readonly class ChatChanged implements ShouldBroadcastNow, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable;

    public function __construct(
        public string $gameId,
        public string $boardGameKey,
    ) {}

    public function broadcastOn(): Channel
    {
        return GameChanged::channel($this->gameId, $this->boardGameKey, '.chat');
    }

    /**
     * @return array{}
     */
    public function broadcastWith(): array
    {
        return [];
    }
}
