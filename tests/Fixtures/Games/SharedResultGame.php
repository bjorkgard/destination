<?php

namespace Tests\Fixtures\Games;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\Contracts\SharesResult;
use App\Models\Game;
use Carbon\CarbonInterface;

/**
 * A public co-op game: the whole team wins or loses.
 */
class SharedResultGame extends PublicCounterGame implements SharesResult
{
    public const string KEY = 'shared-result-game';

    /**
     * Create a match that a person finished with a bot: placement 1 for both on a win and 2 on a loss, and no score.
     */
    public static function createFinished(int $placement, ?CarbonInterface $finishedAt = null): Game
    {
        $game = self::createMatch(GameStatus::Finished, ['board_game_key' => self::KEY]);
        $game->seats[1]->update(['bot_level' => BotLevel::Easy]);

        foreach ($game->seats as $seat) {
            $seat->update(['placement' => $placement, 'score' => null, 'finished_at' => $finishedAt ?? now()]);
        }

        return $game;
    }

    public function key(): string
    {
        return self::KEY;
    }

    public function slug(): string
    {
        return 'shared-result';
    }

    public function name(): string
    {
        return 'Shared Result';
    }
}
