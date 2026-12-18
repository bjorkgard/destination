<?php

namespace App\Games\DestinationGoteborg\Jobs;

use App\Games\DestinationGoteborg\Actions\PlayBotTurn;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Sleep;

class LetBotAct implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $gameId,
        public int $version,
        public CarbonImmutable $actAt,
    ) {
        $this->delay($actAt);
    }

    public function handle(PlayBotTurn $playBotTurn): void
    {
        // shortcut: the queue counts whole seconds, so wait for the rest here. It holds a worker for up to a second, so add
        // workers when many rooms play at once.
        Sleep::until($this->actAt);

        $playBotTurn->oneAction($this->gameId, $this->version);
    }
}
