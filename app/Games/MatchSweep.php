<?php

namespace App\Games;

use App\Games\Contracts\MatchRules;
use App\Models\Game;
use Illuminate\Console\Command;
use Illuminate\Console\OutputStyle;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * One run of a command over the matches of every game. Each game is looked up once per run, so a broken manifest is
 * logged once. A match whose game is not registered or has no rules, or whose rules throw, is skipped and the run fails at the end.
 */
final class MatchSweep
{
    /** @var array<string, MatchRules|Throwable> The rules of each key seen so far, or why it has none. */
    private array $rules = [];

    /** @var list<string> The ids of the skipped matches. */
    private array $skipped = [];

    public function __construct(private readonly GameRegistry $registry) {}

    /**
     * Act on the match with the rules of its game. What it throws is reported, and the match skipped.
     *
     * @param  callable(MatchRules): void  $act
     */
    public function act(Game $game, callable $act): void
    {
        $rules = $this->rulesOf($game->board_game_key);

        if ($rules instanceof Throwable) {
            Log::warning($rules->getMessage(), ['game_id' => $game->id, 'board_game_key' => $game->board_game_key]);
            $this->skipped[] = $game->id;

            return;
        }

        rescue(fn () => $act($rules), function () use ($game) {
            $this->skipped[] = $game->id;
        });
    }

    /**
     * Name the skipped matches on stderr, and tell whether the run succeeded.
     */
    public function finish(OutputStyle $output): int
    {
        if ($this->skipped === []) {
            return Command::SUCCESS;
        }

        $output->getErrorStyle()->writeln(count($this->skipped).' skipped: '.implode(', ', $this->skipped));

        return Command::FAILURE;
    }

    private function rulesOf(string $key): MatchRules|Throwable
    {
        if (! array_key_exists($key, $this->rules)) {
            try {
                $this->rules[$key] = $this->registry->forKey($key)->rules();
            } catch (UnknownGame $unknown) {
                $this->rules[$key] = $unknown;
            } catch (Throwable $e) {
                report($e);
                $this->rules[$key] = $e;
            }
        }

        return $this->rules[$key];
    }
}
