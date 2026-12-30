<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\GameStatus;
use App\Games\FourFevers\Clock;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Jobs\EndTimeAtDeadline;
use App\Games\FourFevers\Jobs\LetBotAct;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;

final readonly class SaveMatch
{
    private const int BOT_PAUSE_MILLISECONDS = 1500;

    public function __construct(
        private Engine $engine,
        private RecordResults $recordResults,
    ) {}

    /**
     * Store the match as its next version, with the events that led to it, and the results when it is over. In a room it
     * also sets the clock and plans what happens next. Call it inside a transaction.
     */
    public function handle(Game $game, MatchState $match): void
    {
        if ($game->isRoom()) {
            $match = $match->planned($this->engine, $match->botLevels($game), $game->version + 1, now());
        }

        $match->put($game);
        $game->status = $match->position->isOver() ? GameStatus::Finished : GameStatus::Playing;
        $game->version++;
        $game->save();

        if ($game->status === GameStatus::Finished) {
            $this->recordResults->handle($game);
        }

        $lastSequence = (int) $game->events()->max('sequence');

        $game->events()->createMany(array_map(fn (GameEvent $event, int $index) => [
            'sequence' => $lastSequence + $index + 1,
            'version' => $game->version,
            'type' => $event->type,
            // Everything in the game is open.
            'public' => $event->data,
            'private' => [],
        ], $match->events, array_keys($match->events)));

        if ($match->clock?->waiting->kind === WaitingKind::Bot) {
            LetBotAct::dispatch($game->id, $game->version, now()->addMilliseconds(self::BOT_PAUSE_MILLISECONDS))->afterCommit();
        } elseif ($game->deadline_at !== null && $game->wasChanged('deadline_at')) {
            // A clock that goes on has its job already.
            EndTimeAtDeadline::dispatch($game->id, $game->deadline_at)
                ->delay($game->deadline_at->addSeconds(Clock::GRACE_SECONDS))
                ->afterCommit();
        }
    }
}
