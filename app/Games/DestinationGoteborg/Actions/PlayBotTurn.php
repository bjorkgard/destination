<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Transition;
use App\Models\Game;
use Illuminate\Support\Facades\DB;

/**
 * Plays for the seat whose turn it is in a room, when that is for a bot to do. Nothing happens when the game has moved on
 * from the version.
 */
final readonly class PlayBotTurn
{
    public function __construct(private RunBots $runBots) {}

    public function oneAction(string $gameId, int $version): void
    {
        $this->play($gameId, $version, $this->runBots->act(...));
    }

    public function wholeTurn(string $gameId, int $version): void
    {
        $this->play($gameId, $version, $this->runBots->finishTurn(...));
    }

    /**
     * @param  callable(Transition, int, BotLevel): Transition  $play
     */
    private function play(string $gameId, int $version, callable $play): void
    {
        DB::transaction(function () use ($gameId, $version, $play) {
            $game = Game::query()->lockForUpdate()->find($gameId);

            if ($game?->version !== $version || ! $game->isBotsTurn()) {
                return;
            }

            $seat = $game->state->activeSeat;

            // A seat that was taken back during its turn has no level.
            $game->advance($play(new Transition($game->state), $seat, $game->botLevels()[$seat] ?? BotLevel::Normal));
        });
    }
}
