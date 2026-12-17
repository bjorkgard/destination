<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Str;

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
    $this->get(route('games.show', $game))->assertOk();

    $this->travel(1)->seconds();
    $this->artisan('game:clean')->assertSuccessful();

    expect($game->seats()->first())->guest_hash->toBeNull()->name->toBe(GameSeat::FORMER_PLAYER_NAME)
        ->and($game->seats()->get()->slice(1)->pluck('name')->all())->each->not->toBe(GameSeat::FORMER_PLAYER_NAME);
    $this->get(route('games.show', $game))->assertNotFound();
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
