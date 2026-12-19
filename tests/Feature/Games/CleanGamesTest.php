<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\CounterRules;
use Tests\Fixtures\Games\ThrowingRulesGame;
use Tests\Fixtures\Games\UnbuildableGame;

beforeEach(fn () => $this->freezeSecond());

it('deletes rooms after 2 hours without activity', function () {
    $idle = $this->createRoom(['Anna']);
    $active = $this->createRoom(['Bo']);
    $this->travel(1)->hours();
    $this->joinRoom($active, 'Cia');
    $this->travelTo($idle->updated_at->addHours(2));
    $this->artisan('game:clean')->assertSuccessful();
    $this->assertModelExists($idle->load('seats'));

    $this->travel(1)->seconds();
    $this->artisan('game:clean')->assertSuccessful();

    $this->assertModelMissing($idle)->assertModelMissing($idle->seats[0])->assertModelExists($active);
});

it('deletes unfinished games after 7 days and keeps finished ones', function () {
    $unfinished = [$this->startGame('easy'), $this->startRoom(['Anna', 'Bo'])];
    $finished = Game::factory()->create(['status' => GameStatus::Finished]);
    $this->travel(7)->days();
    $this->artisan('game:clean')->assertSuccessful();
    $this->assertDatabaseCount('games', 3);

    $this->travel(1)->seconds();
    $this->artisan('game:clean')->assertSuccessful();

    $this->assertModelExists($finished)->assertModelMissing($unfinished[0])->assertModelMissing($unfinished[1]);
    $this->assertDatabaseEmpty('game_seats')->assertDatabaseEmpty('game_events');
});

it('counts the 7 days of an unfinished game from its last change', function () {
    $game = $this->startRoom(['Anna', 'Bo']);
    $this->travel(6)->days();
    $this->actAsGuest($this->personToAct($game))->sendAction($game, $game->version, 0)->assertOk();
    $this->travel(2)->days();

    $this->artisan('game:clean')->assertSuccessful();

    $this->assertModelExists($game);
});

it('forgets who played a finished game after 90 days', function () {
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Finished]);
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    $this->travel(90)->days();
    $this->artisan('game:clean')->assertSuccessful();
    $this->get(route('destination-goteborg.matches.show', $game))->assertOk();

    $this->travel(1)->seconds();
    $this->artisan('game:clean')->assertSuccessful();

    expect($game->seats()->first())->guest_hash->toBeNull()->name->toBe(GameSeat::FORMER_PLAYER_NAME)
        ->and($game->seats()->get()->slice(1)->pluck('name')->all())->each->not->toBe(GameSeat::FORMER_PLAYER_NAME);
    $this->get(route('destination-goteborg.matches.show', $game))->assertNotFound();
});

it('records the results of finished games that have none, once', function () {
    $game = $this->startGame('normal');
    $this->playToTheEnd($game);
    $recorded = $game->seats()->get()->map->only(['score', 'placement', 'claimed_routes', 'finished_at'])->all();
    GameSeat::query()->update(['score' => null, 'placement' => null, 'claimed_routes' => null, 'finished_at' => null]);
    $playing = $this->actAsGuest('other')->startRoom(['Anna', 'Bo']);

    $this->artisan('game:clean')->assertSuccessful();
    $this->artisan('game:clean')->assertSuccessful();

    expect($game->seats()->get()->map->only(['score', 'placement', 'claimed_routes', 'finished_at'])->all())->toEqual($recorded)
        ->and($playing->seats()->whereNotNull('placement')->exists())->toBeFalse();
});

it('is scheduled', function () {
    $this->artisan('schedule:list')->expectsOutputToContain('game:clean')->assertSuccessful();
});

it('records the results of every finished game without them, however many there are', function () {
    $template = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Finished]);
    $games = collect(range(1, 1_100))->map(fn () => [...$template->getRawOriginal(), 'id' => (string) Str::ulid(), 'code' => null]);
    $games->chunk(200)->each(fn ($chunk) => Game::query()->insert($chunk->all()));
    $seats = $games->flatMap(fn ($game) => collect([0, 1])->map(fn ($seat) => ['game_id' => $game['id'], 'seat' => $seat, 'name' => "Seat {$seat}"]));
    $seats->chunk(500)->each(fn ($chunk) => GameSeat::query()->insert($chunk->all()));

    $this->artisan('game:clean')->assertSuccessful();

    expect(GameSeat::query()->whereNull('placement')->count())->toBe(0);
});

describe('another game', function () {
    beforeEach(function () {
        config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class]]);
        $this->rules = app()->instance(CounterRules::class, new CounterRules);
    });

    it('records its results through its own rules, once', function () {
        $game = CounterGame::createMatch(GameStatus::Finished);

        $this->artisan('game:clean')->assertSuccessful();
        $this->artisan('game:clean')->assertSuccessful();

        expect($this->rules->calls)->toBe([['recordResults', $game->id]])
            ->and($game->seats()->pluck('placement')->all())->toBe([1, 2]);
    });

    it('skips a match of a game that is not registered, records the others, and fails naming the match', function () {
        Log::spy();
        $unknown = CounterGame::createMatch(GameStatus::Finished, ['board_game_key' => 'gone-game']);
        $known = CounterGame::createMatch(GameStatus::Finished);

        $this->artisan('game:clean')->expectsOutputToContain("1 skipped: {$unknown->id}")->assertFailed();

        expect($this->rules->calls)->toBe([['recordResults', $known->id]])
            ->and($unknown->seats()->whereNotNull('placement')->exists())->toBeFalse();
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context === ['game_id' => $unknown->id, 'board_game_key' => 'gone-game'])->once();
    });

    it('keeps no part of the results of a match whose rules fail, goes on with the next, and records them next run', function () {
        $rules = app()->instance(CounterRules::class, new class extends CounterRules
        {
            public ?string $failing = null;

            public function recordResults(Game $game): void
            {
                if ($game->id !== $this->failing) {
                    parent::recordResults($game);

                    return;
                }

                $game->seats[0]->update(['placement' => 1]);

                throw new RuntimeException('The scoring failed.');
            }
        });
        $failing = CounterGame::createMatch(GameStatus::Finished);
        $next = CounterGame::createMatch(GameStatus::Finished);
        $rules->failing = $failing->id;

        $this->artisan('game:clean')->expectsOutputToContain("1 skipped: {$failing->id}")->assertFailed();

        expect($failing->seats()->whereNotNull('placement')->exists())->toBeFalse()
            ->and($next->seats()->pluck('placement')->all())->toBe([1, 2]);

        $rules->failing = null;
        $this->artisan('game:clean')->assertSuccessful();

        expect($failing->seats()->pluck('placement')->all())->toBe([1, 2]);
    });

    it('logs a broken manifest once per run, however many matches there are', function () {
        Log::spy();
        config(['games.manifests' => [UnbuildableGame::class, CounterGame::class]]);
        CounterGame::createMatch(GameStatus::Finished);
        CounterGame::createMatch(GameStatus::Finished);

        $this->artisan('game:clean')->assertSuccessful();

        expect($this->rules->calls)->toHaveCount(2);
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => ($context['class'] ?? null) === UnbuildableGame::class)->once();
    });

    it('skips the matches of a game whose rules throw, reports it once, and still records the others and deletes due rooms', function () {
        Log::spy();
        config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class, ThrowingRulesGame::class]]);
        $broken = CounterGame::createMatch(GameStatus::Finished, ['board_game_key' => 'configurable-game']);
        $known = CounterGame::createMatch(GameStatus::Finished);
        $idle = $this->createRoom(['Anna']);
        $this->travelTo($idle->updated_at->addHours(2)->addSecond());

        $this->artisan('game:clean')->expectsOutputToContain("1 skipped: {$broken->id}")->assertFailed();

        expect($this->rules->calls)->toBe([['recordResults', $known->id]]);
        $this->assertModelMissing($idle);
    });
});
