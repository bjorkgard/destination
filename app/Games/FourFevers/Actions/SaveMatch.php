<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\GameStatus;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\MatchState;
use App\Models\Game;

final readonly class SaveMatch
{
    public function __construct(private RecordResults $recordResults) {}

    /**
     * Store the match as its next version, with the events that led to it, and the results when it is over. Call it inside
     * a transaction.
     */
    public function handle(Game $game, MatchState $match): void
    {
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
    }
}
