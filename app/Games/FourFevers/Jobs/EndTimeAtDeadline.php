<?php

namespace App\Games\FourFevers\Jobs;

use App\Games\FourFevers\Actions\EndTime;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

class EndTimeAtDeadline implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $gameId,
        public CarbonImmutable $deadline,
    ) {}

    public function handle(EndTime $endTime): void
    {
        $endTime->handle($this->gameId, $this->deadline);
    }
}
