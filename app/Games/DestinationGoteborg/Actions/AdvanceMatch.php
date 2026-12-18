<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\GameEvent as EngineEvent;
use App\Games\DestinationGoteborg\Jobs\EndTurnAtDeadline;
use App\Games\DestinationGoteborg\Jobs\LetBotAct;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Transition;
use App\Models\Game;

final readonly class AdvanceMatch
{
    /** For a whole turn, and for the starting trips together. */
    private const int TURN_SECONDS = 90;

    /** The time after the deadline in which a move still counts, because it takes time to arrive. */
    private const int GRACE_SECONDS = 1;

    private const int BOT_PAUSE_MILLISECONDS = 1500;

    public function __construct(private RecordResults $recordResults) {}

    /**
     * Store a new state as the next version, with the events that led to it, and plan what happens next in a room. Call it
     * inside a transaction.
     */
    public function handle(Game $game, Transition $transition): void
    {
        $activeSeat = $transition->state->activeSeat;
        $wasFinished = $game->status === GameStatus::Finished;
        $previous = MatchState::of($game);
        $isSameTurn = $previous !== null && $previous->activeSeat === $activeSeat;

        MatchState::put($game, $transition->state);
        $game->status = $transition->state->phase === Phase::Finished ? GameStatus::Finished : GameStatus::Playing;

        if ($game->isRoom() && ! $isSameTurn) {
            $hasDeadline = $game->status === GameStatus::Playing && ! array_key_exists($activeSeat ?? -1, $game->botLevels());
            // Whole seconds, as the database stores it.
            $game->deadline_at = $hasDeadline ? now()->startOfSecond()->addSeconds(self::TURN_SECONDS) : null;
        }

        $game->version++;
        $game->save();

        if ($game->status === GameStatus::Finished && ! $wasFinished) {
            $this->recordResults->handle($game);
        }

        $lastSequence = (int) $game->events()->max('sequence');

        $game->events()->createMany(array_map(fn (EngineEvent $event, int $index) => [
            'sequence' => $lastSequence + $index + 1,
            'version' => $game->version,
            'type' => $event->type,
            'public' => $event->public,
            'private' => $event->private,
        ], $transition->events, array_keys($transition->events)));

        if (MatchState::isBotsTurn($game)) {
            LetBotAct::dispatch($game->id, $game->version, now()->addMilliseconds(self::BOT_PAUSE_MILLISECONDS))->afterCommit();
        } elseif ($game->deadline_at !== null && ! $isSameTurn) {
            EndTurnAtDeadline::dispatch($game->id, $game->deadline_at)
                ->delay($game->deadline_at->addSeconds(self::GRACE_SECONDS))
                ->afterCommit();
        }
    }
}
