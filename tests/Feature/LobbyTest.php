<?php

use App\Enums\BotLevel;
use App\Enums\GameStage;
use App\Enums\GameStatus;
use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Models\BoardGame;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\PublicCounterGame;
use Tests\Fixtures\Games\SharedResultGame;
use Tests\Fixtures\Games\UnroutableGame;

beforeEach(function () {
    $this->withoutVite();
    $this->travelTo('2026-12-23 12:00:00');
    $this->player = User::factory()->create(['handle' => 'Åsa']);
    lobbyGames(DestinationGoteborg::class);
});

/**
 * Register the games and put each in the catalog, as games:sync does.
 *
 * @param  class-string<GameManifest>  ...$classes
 */
function lobbyGames(string ...$classes): void
{
    config(['games.manifests' => $classes]);

    foreach ($classes as $class) {
        $manifest = app($class);
        BoardGame::query()->updateOrCreate(['key' => $manifest->key()], [
            'slug' => $manifest->slug(), 'name' => $manifest->name(), 'description' => $manifest->description(),
            'version' => $manifest->version(), 'is_beta' => $manifest->stage() !== GameStage::Released,
        ]);
    }
}

/** The token in the cookie of this guest's browser. */
function lobbyToken(string $guest): string
{
    return hash('sha256', $guest);
}

/**
 * A match that an account, or the guest with that name, finished against a bot or with another person.
 */
function finishedMatch(User|string $player, string $finishedAt, int $placement = 2, bool $withPeople = false, string $gameKey = 'destination-goteborg'): GameSeat
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Finished, 'board_game_key' => $gameKey]);

    if ($withPeople) {
        $game->seats[1]->update(['bot_level' => null, 'name' => 'Opponent Olle']);
    }

    $game->seats[1]->update(['finished_at' => $finishedAt, 'placement' => 1]);
    $game->seats[0]->update([
        'user_id' => $player instanceof User ? $player->id : null,
        'guest_hash' => $player instanceof User ? null : hash('sha256', lobbyToken($player)),
        'score' => 40,
        'placement' => $placement,
        'finished_at' => $finishedAt,
    ]);

    return $game->seats[0];
}

/**
 * A running match against a bot, or else what the columns of the game say, with a seat of an account or of the guest
 * with that name.
 *
 * @param  array<string, mixed>  $columns
 */
function openMatch(User|string $player, array $columns = []): GameSeat
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Playing, ...$columns]);
    $game->seats[0]->update($player instanceof User
        ? ['user_id' => $player->id]
        : ['guest_hash' => hash('sha256', lobbyToken($player))]);

    return $game->seats[0];
}

it('shows a guest the games, and leaves the browser without a cookie', function () {
    $this->get(route('lobby'))
        ->assertOk()
        ->assertCookieMissing(IdentifyGuest::COOKIE)
        ->assertInertia(fn ($page) => $page
            ->component('lobby')
            ->where('games', [[
                'slug' => 'destination-goteborg',
                'name' => 'Destination Göteborg',
                'description' => app(DestinationGoteborg::class)->description(),
                'version' => app(DestinationGoteborg::class)->version(),
                'stage' => 'released',
                'lastPlayed' => null,
                'address' => url('games/destination-goteborg'),
                'openMatches' => [],
            ]])
            ->where('statistics', null));
});

it('shows a player when each game was last played, and their results per split', function () {
    lobbyGames(DestinationGoteborg::class, PublicCounterGame::class);
    finishedMatch($this->player, '2025-11-30 12:00:00', placement: 1, withPeople: true);
    finishedMatch($this->player, '2026-12-01 12:00:00');
    finishedMatch($this->player, '2026-12-03 12:00:00', placement: 1, gameKey: PublicCounterGame::KEY);

    $this->actingAs($this->player)->get(route('lobby'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->pluck('lastPlayed', 'slug')->all() === ['destination-goteborg' => '1 Dec', 'public-counter' => '3 Dec'])
        ->where('statistics', [
            'people' => ['games' => 1, 'wins' => 1],
            'bots' => ['games' => 2, 'wins' => 1],
            // The game played latest first: the page finds its lit box by this order.
            'played' => [
                ['slug' => 'public-counter', 'name' => 'Public Counter', 'people' => ['games' => 0, 'wins' => 0], 'bots' => ['games' => 1, 'wins' => 1]],
                ['slug' => 'destination-goteborg', 'name' => 'Destination Göteborg', 'people' => ['games' => 1, 'wins' => 1], 'bots' => ['games' => 1, 'wins' => 0]],
            ],
        ]));
});

it('says nothing about a hidden beta game to a visitor without access, also one who played it', function (?string $handle) {
    lobbyGames(DestinationGoteborg::class, CounterGame::class);
    $visitor = $handle === null ? 'me' : $this->player;
    finishedMatch($visitor, '2026-12-01 12:00:00', gameKey: CounterGame::KEY);
    $running = openMatch($visitor, ['board_game_key' => CounterGame::KEY]);
    openMatch($visitor, ['board_game_key' => CounterGame::KEY, 'status' => GameStatus::Lobby, 'code' => 'HDN234']);

    $response = $visitor instanceof User
        ? $this->actingAs($visitor)->get(route('lobby'))
        : $this->withCookie(IdentifyGuest::COOKIE, lobbyToken($visitor))->get(route('lobby'));

    $response->assertOk()
        ->assertDontSee('counter-game')
        ->assertDontSee('Counter Game')
        ->assertDontSee('Count together')
        ->assertDontSee($running->game_id)
        ->assertDontSee('HDN234')
        ->assertInertia(fn ($page) => $page->has('games', 1)->where('games.0.openMatches', [])->where('statistics', null));
})->with(['a guest' => [null], 'a player' => ['Åsa']]);

it('shows a beta game to a user with beta access, and says so', function () {
    lobbyGames(DestinationGoteborg::class, CounterGame::class);

    $this->actingAs(User::factory()->betaTester()->create())->get(route('lobby'))->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->pluck('stage', 'slug')->all() === ['destination-goteborg' => 'released', 'counter-game' => 'beta']));
});

it('tells an admin that a game is in closed beta, whatever its row says', function () {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(stage: GameStage::ClosedBeta));
    lobbyGames(DestinationGoteborg::class, CounterGame::class, ConfigurableGame::class);
    BoardGame::query()->update(['is_beta' => false]);

    $this->actingAs(User::factory()->admin()->create())->get(route('lobby'))->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->pluck('stage', 'slug')->all() === ['destination-goteborg' => 'released', 'configurable-game' => 'closed-beta']));
});

it('leaves out a retired game and its results', function () {
    finishedMatch($this->player, '2026-12-01 12:00:00');
    BoardGame::query()->update(['retired_at' => now()]);

    $this->actingAs($this->player)->get(route('lobby'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', [])
        ->where('statistics', null));
});

it('describes each game in the language of the visitor, or in English without a Swedish text', function (string $locale, string $description) {
    lobbyGames(DestinationGoteborg::class, PublicCounterGame::class);

    $this->withCookie(HandleLocale::COOKIE, $locale)->get(route('lobby'))->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->pluck('description', 'slug')->all() === [
            'destination-goteborg' => $description,
            'public-counter' => 'Count together, one turn at a time.',
        ]));
})->with([
    'Swedish' => ['sv', 'Ta spårvagns- och färjelinjer över Göteborg och knyt ihop stationerna på dina resor.'],
    'English' => ['en', fn () => app(DestinationGoteborg::class)->description()],
]);

it('lists a game without an address beside one that works', function () {
    lobbyGames(UnroutableGame::class, DestinationGoteborg::class);

    $this->get(route('lobby'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->pluck('address', 'slug')->sortKeys()->all() === [
            'configurable-game' => null,
            'destination-goteborg' => url('games/destination-goteborg'),
        ]));
});

it('sends a player without a handle to choose one, and then back', function () {
    $this->actingAs(User::factory()->create(['handle' => null]))->get(route('lobby'))->assertRedirect(route('handle.create'));

    expect(session('url.intended'))->toBe(route('lobby'));
});

it('counts the results of this browser for a guest, and renews no cookie', function () {
    finishedMatch('me', '2026-12-01 12:00:00', placement: 1);
    finishedMatch('another', '2026-12-02 12:00:00');

    $this->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'))->get(route('lobby'))
        ->assertCookieMissing(IdentifyGuest::COOKIE)
        ->assertInertia(fn ($page) => $page
            ->where('games.0.lastPlayed', '1 Dec')
            ->where('statistics.bots', ['games' => 1, 'wins' => 1])
            ->where('statistics.people', ['games' => 0, 'wins' => 0]));
});

it('counts the results of the account only, when a player is logged in', function () {
    finishedMatch('me', '2026-12-01 12:00:00', placement: 1);
    $this->actingAs($this->player)->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'));

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('statistics', null));

    finishedMatch($this->player, '2026-12-02 12:00:00');

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('statistics.bots', ['games' => 1, 'wins' => 0]));
});

it('counts a win and a loss of a team that shares the result', function () {
    lobbyGames(SharedResultGame::class);
    foreach ([1, 2] as $placement) {
        SharedResultGame::createFinished($placement)->seats[0]->update(['user_id' => $this->player->id]);
    }

    $this->actingAs($this->player)->get(route('lobby'))
        ->assertInertia(fn ($page) => $page->where('statistics.bots', ['games' => 2, 'wins' => 1]));
});

it('counts nothing for a browser without a guest cookie that can be used', function (?string $cookie) {
    // Its bot has a finished seat without account and without guest.
    finishedMatch($this->player, '2026-12-01 12:00:00');

    if ($cookie !== null) {
        $this->withCookie(IdentifyGuest::COOKIE, $cookie);
    }

    $this->get(route('lobby'))->assertOk()->assertCookieMissing(IdentifyGuest::COOKIE)
        ->assertInertia(fn ($page) => $page->where('statistics', null)->where('games.0.lastPlayed', null));
})->with(['none' => [null], 'an empty one' => [''], 'a malformed one' => ['not-a-token']]);

it('keeps the results of a guest who registers', function () {
    $seat = finishedMatch('me', '2026-12-01 12:00:00', placement: 1);
    $this->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'))->withCredentials();

    $this->post(route('register.store'), [
        'name' => 'Test User', 'email' => 'new@example.com', 'password' => 'password', 'password_confirmation' => 'password',
        'handle' => 'Pär-1', 'avatar' => 'general/meeple',
    ])->assertRedirect(route('attach-games.create'));
    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('statistics', null));
    $this->post(route('attach-games.store'), ['games' => [$seat->game_id]])->assertSessionHasNoErrors();

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('statistics.bots', ['games' => 1, 'wins' => 1]));
});

it('shows what is not finished, running matches first and the latest changed first, and only what the page needs', function () {
    $room = openMatch($this->player, ['status' => GameStatus::Lobby, 'code' => 'ABC234', 'updated_at' => now()->subMinute()]);
    $older = openMatch($this->player, ['updated_at' => now()->subDays(3)]);
    $newer = openMatch($this->player, ['updated_at' => now()->subHours(2)]);
    $newer->game->seats[1]->update(['bot_level' => null, 'name' => 'Opponent Olle']);
    openMatch($this->player, ['status' => GameStatus::Finished]);

    $this->actingAs($this->player)->get(route('lobby'))->assertOk()
        ->assertDontSee('Opponent Olle')
        ->assertInertia(fn ($page) => $page->where('games.0.openMatches', [
            [
                'address' => route('destination-goteborg.matches.show', $newer->game_id), 'roomCode' => null, 'withPeople' => true,
                'changed' => '2 hours ago', 'changedAt' => now()->subHours(2)->getTimestamp(),
            ],
            [
                'address' => route('destination-goteborg.matches.show', $older->game_id), 'roomCode' => null, 'withPeople' => false,
                'changed' => '3 days ago', 'changedAt' => now()->subDays(3)->getTimestamp(),
            ],
            [
                'address' => route('destination-goteborg.rooms.show', 'ABC234'), 'roomCode' => 'ABC234', 'withPeople' => false,
                'changed' => '1 minute ago', 'changedAt' => $room->game->updated_at->getTimestamp(),
            ],
        ]));
});

it('says in the language of the visitor how long ago a match changed', function () {
    openMatch('me', ['updated_at' => now()->subHours(2)]);

    $this->withCookies([HandleLocale::COOKIE => 'sv', IdentifyGuest::COOKIE => lobbyToken('me')])->get(route('lobby'))
        ->assertInertia(fn ($page) => $page->where('games.0.openMatches.0.changed', 'för 2 timmar sedan'));
});

it('opens every link it shows', function (?string $handle) {
    $visitor = $handle === null ? 'me' : $this->player;
    openMatch($visitor);
    openMatch($visitor, ['status' => GameStatus::Lobby, 'code' => 'ABC234']);
    $visitor instanceof User ? $this->actingAs($visitor) : $this->withCookie(IdentifyGuest::COOKIE, lobbyToken($visitor));

    $rows = $this->get(route('lobby'))->inertiaProps('games.0.openMatches');

    expect($rows)->toHaveCount(2);
    $this->get($rows[0]['address'])->assertOk()->assertInertia(fn ($page) => $page->component('destination-goteborg/pages/games/show'));
    $this->get($rows[1]['address'])->assertOk()->assertInertia(fn ($page) => $page->where('status', 'lobby'));
})->with(['a guest' => [null], 'a player' => ['Åsa']]);

it('leads on to the match when the room has started meanwhile', function () {
    $room = openMatch($this->player, ['status' => GameStatus::Lobby, 'code' => 'ABC234']);
    $address = $this->actingAs($this->player)->get(route('lobby'))->inertiaProps('games.0.openMatches.0.address');
    $room->game->update(['status' => GameStatus::Playing]);

    $this->followingRedirects()->get($address)->assertOk()
        ->assertInertia(fn ($page) => $page->component('destination-goteborg/pages/games/show'));
});

it('shows a room for as long as people can join it', function (int $minutes, int $rows) {
    openMatch($this->player, ['status' => GameStatus::Lobby, 'code' => 'ABC234', 'updated_at' => now()->subMinutes($minutes)]);

    $this->actingAs($this->player)->get(route('lobby'))->assertInertia(fn ($page) => $page->has('games.0.openMatches', $rows));
})->with(['1 h 59 min' => [119, 1], '2 h 1 min' => [121, 0]]);

it('leaves out a match that the visitor left', function (?string $handle) {
    $visitor = $handle === null ? 'me' : $this->player;
    openMatch($visitor)->update(['left_at' => now()]);
    $visitor instanceof User ? $this->actingAs($visitor) : $this->withCookie(IdentifyGuest::COOKIE, lobbyToken($visitor));

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('games.0.openMatches', []));
})->with(['a guest' => [null], 'a player' => ['Åsa']]);

it('goes by the seat of the account where the browser has a guest seat in the same match', function (bool $isFirst, bool $hasLeft, int $rows) {
    $seats = openMatch($this->player)->game->seats;
    // The order of the seats must not decide.
    [$own, $guest] = $isFirst ? [$seats[0], $seats[1]] : [$seats[1], $seats[0]];
    $guest->update(['user_id' => null, 'bot_level' => null, 'guest_hash' => hash('sha256', lobbyToken('me'))]);
    $own->update(['user_id' => $this->player->id, 'bot_level' => null, 'left_at' => $hasLeft ? now() : null]);
    $this->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'));

    $this->actingAs($this->player)->get(route('lobby'))->assertInertia(fn ($page) => $page->has('games.0.openMatches', $rows));
})->with(['account first' => [true], 'guest first' => [false]])->with(['sits' => [false, 1], 'left' => [true, 0]]);

it('shows a player the guest seats of this browser, but not those that the account declined', function () {
    $offered = openMatch('me');
    $declined = openMatch('me');
    $this->player->declinedGuestSeats()->attach($declined);
    $this->actingAs($this->player)->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'));

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page
        ->has('games.0.openMatches', 1)
        ->where('games.0.openMatches.0.address', route('destination-goteborg.matches.show', $offered->game_id)));
});

it('shows no match of anyone else, nor of a bot', function (?string $cookie) {
    openMatch('another');
    openMatch(User::factory()->create());

    if ($cookie !== null) {
        $this->withCookie(IdentifyGuest::COOKIE, $cookie);
    }

    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('games.0.openMatches', []));
    $this->actingAs($this->player)->get(route('lobby'))->assertInertia(fn ($page) => $page->where('games.0.openMatches', []));
})->with(['no cookie' => [null], 'an empty one' => [''], 'a malformed one' => ['not-a-token'], 'another browser' => [fn () => lobbyToken('me')]]);

it('shows the ten latest of eleven matches in a game', function () {
    $matches = collect(range(1, 11))->map(fn (int $hours) => openMatch($this->player, ['updated_at' => now()->subHours($hours)]));

    $this->actingAs($this->player)->get(route('lobby'))->assertInertia(fn ($page) => $page
        ->where('games.0.openMatches', fn ($rows) => $rows->pluck('address')->all() === $matches->take(10)
            ->map(fn (GameSeat $seat) => route('destination-goteborg.matches.show', $seat->game_id))->all()));
});

it('leaves out matches without an address before it counts ten, also in a game without a front page', function () {
    lobbyGames(PublicCounterGame::class);
    Route::get('games/public-counter/rooms/{room}', fn () => 'room')->name('public-counter.rooms.show');
    Route::getRoutes()->refreshNameLookups();
    collect(range(1, 10))->each(fn () => openMatch($this->player, ['board_game_key' => PublicCounterGame::KEY]));
    openMatch($this->player, ['board_game_key' => PublicCounterGame::KEY, 'status' => GameStatus::Lobby, 'code' => 'ABC234']);

    $this->actingAs($this->player)->get(route('lobby'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', fn ($games) => $games->firstWhere('slug', 'public-counter')['address'] === null
            && array_column($games->firstWhere('slug', 'public-counter')['openMatches'], 'roomCode') === ['ABC234']));
});

it('stays open when the limit of the public pages is used up', function () {
    foreach (range(1, 60) as $visit) {
        $this->get(route('players.show', 'nobody'));
    }

    $this->get(route('players.show', 'nobody'))->assertTooManyRequests();
    $this->get(route('lobby'))->assertOk();
});

it('limits a player without closing the lobby for another behind the same address', function () {
    $this->actingAs($this->player);

    foreach (range(1, 60) as $visit) {
        $this->get(route('lobby'))->assertOk();
    }

    $this->get(route('lobby'))->assertTooManyRequests();
    $this->actingAs(User::factory()->create())->get(route('lobby'))->assertOk();
});

it('limits a guest with a cookie without closing the lobby for another behind the same address', function () {
    $this->withCookie(IdentifyGuest::COOKIE, lobbyToken('me'));

    foreach (range(1, 60) as $visit) {
        $this->get(route('lobby'))->assertOk();
    }

    $this->get(route('lobby'))->assertTooManyRequests();
    $this->withCookie(IdentifyGuest::COOKIE, lobbyToken('another'))->get(route('lobby'))->assertOk();
});

it('limits guests without a cookie by their address only', function () {
    foreach (range(1, 61) as $visit) {
        $this->get(route('lobby'))->assertOk();
    }

    // With the key that the throttle middleware makes, because 600 real visits would take seconds.
    foreach (range(62, 600) as $visit) {
        RateLimiter::hit(md5('lobby127.0.0.1'));
    }

    $this->get(route('lobby'))->assertTooManyRequests();
});

it('takes two queries on the seats and stays fast with 1,000 finished matches', function (array $gameKeys) {
    lobbyGames(DestinationGoteborg::class, PublicCounterGame::class);
    $rows = collect(range(1, 1000))->map(fn (int $index) => ['id' => (string) Str::uuid(), 'index' => $index]);
    DB::table('games')->insert($rows->map(fn ($row) => [
        'id' => $row['id'], 'board_game_key' => $gameKeys[$row['index'] % count($gameKeys)],
        'map_version' => 1, 'status' => 'finished', 'version' => 9, 'created_at' => now(), 'updated_at' => now(),
    ])->all());
    foreach ($rows->chunk(250) as $chunk) {
        DB::table('game_seats')->insert($chunk->flatMap(fn ($row) => [
            ['game_id' => $row['id'], 'seat' => 0, 'name' => 'Åsa', 'user_id' => $this->player->id, 'bot_level' => null, 'placement' => $row['index'] % 3 + 1, 'finished_at' => now()->addMinutes($row['index'])],
            ['game_id' => $row['id'], 'seat' => 1, 'name' => 'Anna', 'user_id' => null, 'bot_level' => intdiv($row['index'], 2) % 2 === 0 ? 'easy' : null, 'placement' => null, 'finished_at' => null],
        ])->all());
    }
    $this->actingAs($this->player);

    DB::enableQueryLog();
    $response = $this->get(route('lobby'));
    $seatQueries = collect(DB::getQueryLog())->filter(fn ($query) => str_contains($query['query'], 'game_seats'));
    // The fastest of three, so that a busy machine does not fail a fast page.
    $milliseconds = min(array_map(function () {
        $started = hrtime(true);
        $this->get(route('lobby'));

        return (hrtime(true) - $started) / 1e6;
    }, range(1, 3)));

    $response->assertInertia(fn ($page) => $page
        ->where('statistics.people.games', 500)
        ->where('statistics.bots.games', 500)
        ->has('statistics.played', count($gameKeys)));
    expect($seatQueries)->toHaveCount(2)
        ->and($milliseconds)->toBeLessThan(300);
})->with([
    'one played game' => [['destination-goteborg']],
    'two played games' => [['destination-goteborg', PublicCounterGame::KEY]],
]);

it('tells the page whether the player has confirmed their email, which its line about it needs', function () {
    $this->actingAs(User::factory()->unverified()->create())->get(route('lobby'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('auth.user.email_verified_at', null));
});
