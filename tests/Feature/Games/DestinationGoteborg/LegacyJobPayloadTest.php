<?php

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Sleep;

/**
 * A LetBotAct job as the database queue stored it before the game moved into its module, for game
 * 00000000-0000-0000-0000-000000000000 at version 7. Deploys and rollbacks leave such jobs in the queue.
 */
const LEGACY_LET_BOT_ACT_PAYLOAD = <<<'JSON'
{"uuid":"cadd7fcd-061e-4774-9c3b-52df1e97720b","displayName":"App\\Jobs\\LetBotAct","job":"Illuminate\\Queue\\CallQueuedHandler@call","maxTries":null,"maxExceptions":null,"failOnTimeout":false,"countCrashesAsExceptions":false,"backoff":null,"timeout":null,"retryUntil":null,"deleteWhenMissingModels":false,"data":{"commandName":"App\\Jobs\\LetBotAct","command":"O:18:\"App\\Jobs\\LetBotAct\":5:{s:6:\"gameId\";s:36:\"00000000-0000-0000-0000-000000000000\";s:7:\"version\";i:7;s:5:\"actAt\";O:22:\"Carbon\\CarbonImmutable\":3:{s:4:\"date\";s:26:\"2026-12-18 12:00:00.000000\";s:13:\"timezone_type\";i:3;s:8:\"timezone\";s:3:\"UTC\";}s:5:\"delay\";r:4;s:11:\"afterCommit\";b:1;}","batchId":null},"createdAt":1797575213,"delay":null}
JSON;

it('lets a bot act on a LetBotAct job queued before the module move', function () {
    $game = $this->startRoom(['Anna'], ['normal']);
    $this->keepStartingTrips($game, ['Anna']);

    while (! $game->isBotsTurn()) {
        $this->sendAction($game, $game->version, 0)->assertOk();
        $game->refresh();
    }

    $version = $game->version;
    DB::table('jobs')->delete();
    DB::table('jobs')->insert([
        'queue' => 'default',
        'payload' => strtr(LEGACY_LET_BOT_ACT_PAYLOAD, [
            '00000000-0000-0000-0000-000000000000' => $game->id,
            'i:7;' => "i:{$version};",
            '2026-12-18 12:00:00.000000' => now()->utc()->format('Y-m-d H:i:s.u'),
        ]),
        'attempts' => 0,
        'available_at' => now()->getTimestamp(),
        'created_at' => now()->getTimestamp(),
    ]);
    Sleep::fake();

    expect($this->runDueJobs())->toBe(1)
        ->and($game->refresh()->version)->toBe($version + 1);
});
