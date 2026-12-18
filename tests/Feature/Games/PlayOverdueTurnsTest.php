<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use Illuminate\Support\Facades\Log;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\CounterRules;
use Tests\Fixtures\Games\ThrowingRulesGame;
use Tests\Fixtures\Games\UnbuildableGame;

beforeEach(function () {
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class]]);
    $this->rules = app()->instance(CounterRules::class, new CounterRules);
});

it('plays an overdue turn of another game through its own rules, once', function () {
    $game = CounterGame::createMatch(GameStatus::Playing, ['deadline_at' => now()->subMinute()]);

    $this->artisan('game:play-overdue')->assertSuccessful();
    $this->artisan('game:play-overdue')->assertSuccessful();

    expect($this->rules->calls)->toBe([['playOverdue', $game->id]])
        ->and($game->refresh()->state)->toBe(['count' => 1])
        ->and($game->deadline_at->isFuture())->toBeTrue();
});

it('skips a match of a game that is not registered, plays the others, and fails naming the match', function () {
    Log::spy();
    $unknown = CounterGame::createMatch(GameStatus::Playing, ['board_game_key' => 'gone-game', 'deadline_at' => now()->subMinute()]);
    $known = CounterGame::createMatch(GameStatus::Playing, ['deadline_at' => now()->subMinute()]);

    $this->artisan('game:play-overdue')->expectsOutputToContain("1 skipped: {$unknown->id}")->assertFailed();

    expect($this->rules->calls)->toBe([['playOverdue', $known->id]])
        ->and($unknown->refresh()->state)->toBe(['count' => 0]);
    Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context === ['game_id' => $unknown->id, 'board_game_key' => 'gone-game'])->once();
});

it('logs a broken manifest once per run, however many matches there are', function () {
    Log::spy();
    config(['games.manifests' => [UnbuildableGame::class, CounterGame::class]]);
    CounterGame::createMatch(GameStatus::Playing, ['deadline_at' => now()->subMinute()]);
    CounterGame::createMatch(GameStatus::Playing, ['deadline_at' => now()->subMinute()]);

    $this->artisan('game:play-overdue')->assertSuccessful();

    expect($this->rules->calls)->toHaveCount(2);
    Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => ($context['class'] ?? null) === UnbuildableGame::class)->once();
});

it('skips the matches of a game whose rules throw, plays the others, and fails naming the match', function () {
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class, ThrowingRulesGame::class]]);
    $broken = CounterGame::createMatch(GameStatus::Playing, ['board_game_key' => 'configurable-game', 'deadline_at' => now()->subMinute()]);
    $known = CounterGame::createMatch(GameStatus::Playing, ['deadline_at' => now()->subMinute()]);

    $this->artisan('game:play-overdue')->expectsOutputToContain("1 skipped: {$broken->id}")->assertFailed();

    expect($this->rules->calls)->toBe([['playOverdue', $known->id]]);
});
