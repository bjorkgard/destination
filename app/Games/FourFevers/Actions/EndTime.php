<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Clock;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Waiting;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;

/**
 * Carries out what it leads to when the time of a person in a room is up (R13.5).
 */
final readonly class EndTime
{
    /** After this many in a row a bot holds the seat. */
    private const int MISSED_TURNS_ALLOWED = 2;

    public function __construct(
        private Engine $engine,
        private RunBots $runBots,
        private SaveMatch $saveMatch,
    ) {}

    /**
     * End the time that had this deadline. Nothing happens when the match has another one by now.
     */
    public function handle(string $gameId, CarbonInterface $deadline): void
    {
        DB::transaction(function () use ($gameId, $deadline) {
            $game = Game::query()->lockForUpdate()->find($gameId);

            if ($game?->deadline_at?->equalTo($deadline)) {
                $this->end($game);
            }
        });
    }

    /**
     * End the time if it is up and its job is late or lost. Call it with the match locked, before a person acts (R13.6).
     *
     * @return bool Whether it was up. The person then acted on an outdated position.
     */
    public function ifUp(Game $game): bool
    {
        if ($game->deadline_at === null || now()->lte($game->deadline_at->addSeconds(Clock::GRACE_SECONDS))) {
            return false;
        }

        $this->end($game);

        return true;
    }

    private function end(Game $game): void
    {
        $match = MatchState::of($game);
        $bots = $match->botLevels($game);
        $waiting = Waiting::for($match, $bots, $this->engine);

        $this->saveMatch->handle($game, match ($waiting->kind) {
            WaitingKind::Answer => $match->play($this->engine, $waiting->seat, new Answer(false), $bots),
            // The first order leaves the cards as they were.
            WaitingKind::Forecast => $match->play($this->engine, $waiting->seat, $this->engine->legalActions($match->position, $waiting->seat)[0], $bots),
            WaitingKind::Discard => $this->runBots->discardToLimit($match, $waiting->seat, $bots),
            WaitingKind::Event => $this->endWait($match, $waiting->seat, $bots),
            WaitingKind::Pause => $match->with(
                silent: [...$match->silent, ...array_diff($match->holders($this->engine, $bots), $match->passes, $match->silent)],
                pauseVersion: null,
            ),
            WaitingKind::Turn => $this->missTurn($game, $match, $waiting->seat),
            WaitingKind::Bot, WaitingKind::Nobody => $match,
        });
    }

    /**
     * In the turn of a bot the person also counts as silent for the rest of it, so that the bot goes on.
     *
     * @param  array<int, BotLevel>  $bots
     */
    private function endWait(MatchState $match, int $seat, array $bots): MatchState
    {
        return $match->withoutWait($seat)->with(
            silent: isset($bots[$match->position->activeSeat]) ? array_values(array_unique([...$match->silent, $seat])) : $match->silent,
            pauseVersion: null,
        );
    }

    /**
     * Let a bot finish the turn, one step at a time as in any turn of a bot.
     */
    private function missTurn(Game $game, MatchState $match, int $seat): MatchState
    {
        $missedTurns = $game->seats[$seat]->missed_turns + 1;
        $game->seats[$seat]->update([
            'missed_turns' => $missedTurns,
            'held_by_bot' => $missedTurns >= self::MISSED_TURNS_ALLOWED,
        ]);

        return $match->with(botTurn: $seat, pauseVersion: null);
    }
}
