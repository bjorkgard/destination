<?php

namespace App\Events;

use App\Games\GameRegistry;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Tells the browsers that a game or its lobby has a new version. Anyone may listen to a public game, so it must never hold
 * anything else.
 * Each browser then fetches what its own guest may see. A failure is reported and never stops what changed the game.
 */
final readonly class GameChanged implements ShouldBroadcastNow, ShouldDispatchAfterCommit, ShouldRescue
{
    use Dispatchable;

    public function __construct(
        public string $gameId,
        public string $boardGameKey,
        public int $version,
    ) {}

    /**
     * The channel of a match, for the event and for the page that follows it. It is private while guests may not see the
     * game: routes/channels.php then says who may join. The chat of the match has a channel of its own, by a suffix.
     */
    public static function channel(string $gameId, string $boardGameKey, string $suffix = ''): Channel
    {
        $name = "games.{$gameId}{$suffix}";

        return app(GameRegistry::class)->isVisibleTo($boardGameKey, null) ? new Channel($name) : new PrivateChannel($name);
    }

    public function broadcastOn(): Channel
    {
        return self::channel($this->gameId, $this->boardGameKey);
    }

    /**
     * @return array{version: int}
     */
    public function broadcastWith(): array
    {
        return ['version' => $this->version];
    }
}
