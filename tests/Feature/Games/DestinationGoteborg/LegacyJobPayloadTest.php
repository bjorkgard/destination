<?php

use App\Games\DestinationGoteborg\MatchState;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Sleep;

/**
 * A LetBotAct job as the database queue stored it before the game moved into its module, for game
 * 00000000-0000-0000-0000-000000000000 at version 7. Deploys and rollbacks leave such jobs in the queue.
 */
const LEGACY_LET_BOT_ACT_PAYLOAD = <<<'JSON'
{"uuid":"cadd7fcd-061e-4774-9c3b-52df1e97720b","displayName":"App\\Jobs\\LetBotAct","job":"Illuminate\\Queue\\CallQueuedHandler@call","maxTries":null,"maxExceptions":null,"failOnTimeout":false,"countCrashesAsExceptions":false,"backoff":null,"timeout":null,"retryUntil":null,"deleteWhenMissingModels":false,"data":{"commandName":"App\\Jobs\\LetBotAct","command":"O:18:\"App\\Jobs\\LetBotAct\":5:{s:6:\"gameId\";s:36:\"00000000-0000-0000-0000-000000000000\";s:7:\"version\";i:7;s:5:\"actAt\";O:22:\"Carbon\\CarbonImmutable\":3:{s:4:\"date\";s:26:\"2026-12-18 12:00:00.000000\";s:13:\"timezone_type\";i:3;s:8:\"timezone\";s:3:\"UTC\";}s:5:\"delay\";r:4;s:11:\"afterCommit\";b:1;}","batchId":null},"createdAt":1797575213,"delay":null}
JSON;

/**
 * An EndTurnAtDeadline job under its class name from before the module move, for game
 * 00000000-0000-0000-0000-000000000000 with the deadline 2026-12-18 12:00:00. It was serialized through the shim, whose
 * properties are those of the job before the move.
 */
const LEGACY_END_TURN_AT_DEADLINE_PAYLOAD = <<<'JSON'
{"uuid":"0b5df990-82f8-4c57-9612-4bda1f3093c2","displayName":"App\\Jobs\\EndTurnAtDeadline","job":"Illuminate\\Queue\\CallQueuedHandler@call","maxTries":null,"maxExceptions":null,"failOnTimeout":false,"countCrashesAsExceptions":false,"backoff":null,"timeout":null,"retryUntil":null,"deleteWhenMissingModels":false,"data":{"commandName":"App\\Jobs\\EndTurnAtDeadline","command":"O:26:\"App\\Jobs\\EndTurnAtDeadline\":4:{s:6:\"gameId\";s:36:\"00000000-0000-0000-0000-000000000000\";s:8:\"deadline\";O:22:\"Carbon\\CarbonImmutable\":3:{s:4:\"date\";s:26:\"2026-12-18 12:00:00.000000\";s:13:\"timezone_type\";i:3;s:8:\"timezone\";s:3:\"UTC\";}s:5:\"delay\";O:22:\"Carbon\\CarbonImmutable\":3:{s:4:\"date\";s:26:\"2026-12-18 12:00:01.000000\";s:13:\"timezone_type\";i:3;s:8:\"timezone\";s:3:\"UTC\";}s:11:\"afterCommit\";b:1;}","batchId":null},"createdAt":1797609413,"delay":0}
JSON;

it('lets a bot act on a LetBotAct job queued before the module move', function () {
    $game = $this->startRoom(['Anna'], ['normal']);
    $this->keepStartingTrips($game, ['Anna']);

    while (! MatchState::isBotsTurn($game)) {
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

// Value: protects=an EndTurnAtDeadline job queued under App\Jobs before the module move still ends the turn;
// fails_when=the shim is removed early or the job's promoted properties are renamed; why_new=only LetBotAct's old payload
// was pinned; seam=none; no_claim=a payload serialized by the real pre-move class (this one was made through the shim).
it('ends the turn on an EndTurnAtDeadline job queued before the module move', function () {
    $game = $this->startRoom(['Anna', 'Bo']);
    $this->keepStartingTrips($game, ['Anna', 'Bo']);
    $game->refresh();
    $version = $game->version;
    DB::table('jobs')->delete();
    DB::table('jobs')->insert([
        'queue' => 'default',
        'payload' => strtr(LEGACY_END_TURN_AT_DEADLINE_PAYLOAD, [
            '00000000-0000-0000-0000-000000000000' => $game->id,
            '2026-12-18 12:00:00.000000' => $game->deadline_at->utc()->format('Y-m-d H:i:s.u'),
        ]),
        'attempts' => 0,
        'available_at' => $game->deadline_at->getTimestamp(),
        'created_at' => now()->getTimestamp(),
    ]);
    $this->travelTo($game->deadline_at->addSecond());

    expect($this->runDueJobs())->toBe(1)
        ->and($game->refresh()->version)->toBe($version + 1);
});
