<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Support\Stringable;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('game:play-overdue')->everyMinute();
Schedule::command('game:clean')->hourly();
Schedule::command('chat:clean')->everyMinute();
// A deploy that never ran games:sync leaves the catalog behind without a sign, and it ran no check either.
Schedule::command('games:sync --check')->hourly()
    ->onFailure(fn (Stringable $output) => Log::error("games:sync --check failed.\n{$output}"));
