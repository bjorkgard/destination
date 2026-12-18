<?php

namespace App\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\State\GameState;
use App\Models\Game;

/**
 * The state of a match as the game sees it. The platform stores it as a plain array, which only this game reads.
 */
final class MatchState
{
    /**
     * Get the state of a match, or null when it has not started.
     */
    public static function of(Game $game): ?GameState
    {
        return $game->state === null ? null : GameState::fromArray($game->state);
    }

    /**
     * Set the state of a match. Save the match to store it.
     */
    public static function put(Game $game, GameState $state): void
    {
        $game->state = $state->toArray();
    }

    /**
     * Whether a bot is to act in a room. It may be the turn of a person who took the seat back after the turn began.
     */
    public static function isBotsTurn(Game $game): bool
    {
        return $game->isRoom() && self::of($game)?->activeSeat !== null && $game->deadline_at === null;
    }
}
