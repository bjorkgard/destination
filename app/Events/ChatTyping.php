<?php

namespace App\Events;

use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;

/**
 * Tells the browsers that someone is writing in the chat of a match, but not who: anyone may listen to a public game.
 */
final class ChatTyping implements ShouldBroadcastNow, ShouldDispatchAfterCommit, ShouldRescue
{
    use InteractsWithSockets;

    public function __construct(
        public readonly string $gameId,
        public readonly string $boardGameKey,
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
