<?php

namespace App\Games\FourFevers\Jobs;

use App\Games\FourFevers\Actions\PlayBots;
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

    public function handle(PlayBots $playBots): void
    {
        // shortcut: the queue counts whole seconds, so wait for the rest here. It holds a worker for up to a second, so add
        // workers when many rooms play at once.
        Sleep::until($this->actAt);

        $playBots->oneStep($this->gameId, $this->version);
    }
}
