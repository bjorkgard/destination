<?php

use App\Games\DestinationGoteborg\Jobs\LetBotAct;
use App\Games\DestinationGoteborg\MatchState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Sleep;

it('lets a bot act on a LetBotAct job queued under the module class name', function () {
    $game = $this->startRoom(['Anna'], ['normal']);
    $this->keepStartingTrips($game, ['Anna']);

    while (! MatchState::isBotsTurn($game)) {
        $this->sendAction($game, $game->version, 0)->assertOk();
        $game->refresh();
    }

    $version = $game->version;
    DB::table('jobs')->delete();
    LetBotAct::dispatch($game->id, $version, now());
    Sleep::fake();

    expect(json_decode(DB::table('jobs')->sole()->payload, true)['displayName'])->toBe(LetBotAct::class)
        ->and($this->runDueJobs())->toBe(1)
        ->and($game->refresh()->version)->toBe($version + 1);
});
