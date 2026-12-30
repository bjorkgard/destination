<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Waiting;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Illuminate\Support\Facades\DB;

/**
 * Plays for the bots of a room while the match waits for one of them. Nothing happens when the match has moved on from
 * the version.
 */
final readonly class PlayBots
{
    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
        private SaveMatch $saveMatch,
    ) {}

    public function oneStep(string $gameId, int $version): void
    {
        $this->play($gameId, $version, untilStop: false);
    }

    /**
     * Play on until the match waits for a person or is over.
     */
    public function untilStop(string $gameId, int $version): void
    {
        $this->play($gameId, $version, untilStop: true);
    }

    private function play(string $gameId, int $version, bool $untilStop): void
    {
        DB::transaction(function () use ($gameId, $version, $untilStop) {
            $game = Game::query()->lockForUpdate()->find($gameId);

            if ($game?->version !== $version || ! $game->isRoom()) {
                return;
            }

            $match = MatchState::of($game);

            if (! $this->isForBot($game, $match)) {
                return;
            }

            do {
                $match = $this->runBots->step($match, $match->botLevels($game));
            } while ($untilStop && $this->isForBot($game, $match));

            $this->saveMatch->handle($game, $match);
        });
    }

    private function isForBot(Game $game, MatchState $match): bool
    {
        return Waiting::for($match, $match->botLevels($game), $this->engine)->kind === WaitingKind::Bot;
    }
}
