<?php

namespace App\Games\DestinationGoteborg\Jobs;

use App\Games\DestinationGoteborg\Actions\PlayOverdueTurn;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class EndTurnAtDeadline implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $gameId,
        public CarbonImmutable $deadline,
    ) {}

    public function handle(PlayOverdueTurn $playOverdueTurn): void
    {
        $playOverdueTurn->handle($this->gameId, $this->deadline);
    }
}
