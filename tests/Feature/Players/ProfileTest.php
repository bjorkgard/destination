<?php

use App\Actions\Players\ChangeHandle;
use App\Actions\Players\SummarizeGames;
use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\Contracts\GameManifest;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\BoardGame;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\PublicCounterGame;
use Tests\Fixtures\Games\SharedResultGame;

beforeEach(function () {
    $this->withoutVite();
    $this->freezeSecond();
    $this->player = User::factory()->create(['name' => 'Åsa Realname', 'email' => 'asa@example.com', 'handle' => 'Åsa']);
    registerGames(DestinationGoteborg::class);
});

/**
 * Register the games and put each in the catalog, as games:sync does.
 *
 * @param  class-string<GameManifest>  ...$classes
 */
function registerGames(string ...$classes): void
{
    config(['games.manifests' => $classes]);

    foreach ($classes as $class) {
        $manifest = app($class);
        BoardGame::query()->firstWhere('key', $manifest->key())
            ?? BoardGame::factory()->create(['key' => $manifest->key(), 'slug' => $manifest->slug(), 'name' => $manifest->name()]);
    }
}

/**
 * The props of the player's own profile that depend on the games.
 *
 * @param  array<string, mixed>  $query
 * @return array<string, mixed>
 */
function gameProps(User $viewer, array $query = [], ?User $player = null): array
{
    $address = $player === null ? route('profile', $query) : route('players.show', ['handle' => $player->handle, ...$query]);

    return Arr::only(
        test()->actingAs($viewer)->get($address)->assertOk()->inertiaProps(),
        ['games', 'selected', 'statistics', 'points', 'details', 'detailsFailed'],
    );
}

/**
 * A game the player finished, against a bot or with another person. Each one finishes a minute after the one before.
 *
 * @param  array<string, mixed>  $result
 */
function played(User $user, array $result = [], bool $withPeople = false, string $gameKey = 'destination-goteborg'): GameSeat
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Finished, 'board_game_key' => $gameKey]);

    if ($withPeople) {
        // A person sat there at the start. That a bot holds the seat at the end does not change it.
        $game->seats[1]->update(['bot_level' => null, 'held_by_bot' => true, 'name' => 'Opponent Olle', 'left_early' => true]);
    }

    $game->seats[0]->update([
        'user_id' => $user->id,
        'name' => $user->handle,
        'score' => 40,
        'placement' => 2,
        'trips_completed' => 2,
        'trips_missed' => 1,
        'longest_route' => 4,
        'cars_by_type' => ['1' => 3],
        'claimed_routes' => [],
        'left_early' => false,
        'finished_at' => now()->addMinutes(GameSeat::query()->whereNotNull('finished_at')->count()),
        ...$result,
    ]);

    return $game->seats[0];
}

dataset('unusable games', [
    'an empty game' => '',
    'an array' => [['destination-goteborg']],
    'an unknown game' => 'no-such-game',
]);

describe('statistics', function () {
    test('a new player has no games in either split', function () {
        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->component('players/show')
            ->where('statistics.people.games', 0)
            ->where('statistics.bots.games', 0)
            ->where('games', [])
            ->where('selected', null)
            ->where('points', null)
            ->where('details', null)
            ->where('detailsFailed', false));
    });

    test('headline numbers count finished games only, per split', function () {
        played($this->player, ['score' => 30, 'placement' => 1]);
        played($this->player, ['score' => -5, 'placement' => 3]);
        played($this->player, ['score' => 70, 'placement' => 2], withPeople: true);
        $unfinished = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Playing]);
        $unfinished->seats[0]->update(['user_id' => $this->player->id]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 2)
            ->where('statistics.bots.wins', 1)
            ->where('points.bots.total', 25)
            ->where('points.bots.best', 30)
            ->where('statistics.people.games', 1)
            ->where('statistics.people.wins', 0)
            ->where('points.people.total', 70)
            ->where('points.people.best', 70));
    });

    test('a finished seat of a game that is not on the site changes nothing', function (Closure $removeGame) {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class);
        played($this->player, ['score' => 30, 'claimed_routes' => ['stenpiren-jarntorget']]);
        $profile = gameProps($this->player);
        // The latest seat with a longest route, so it would take the top of the page as well.
        played($this->player, ['score' => 99, 'placement' => 1, 'longest_route' => 9, 'claimed_routes' => ['jarntorget-vasaplatsen']], withPeople: true, gameKey: PublicCounterGame::KEY);
        expect(gameProps($this->player)['games'])->toHaveCount(2);

        $removeGame();

        expect($profile['statistics']['bots']['games'])->toBe(1)
            ->and(gameProps($this->player))->toBe($profile)
            ->and(gameProps($this->player, ['game' => 'public-counter']))->toBe($profile);
    })->with([
        'its manifest is not registered' => [fn () => config(['games.manifests' => [DestinationGoteborg::class]])],
        'it is retired' => [fn () => BoardGame::query()->where('key', PublicCounterGame::KEY)->update(['retired_at' => now()])],
    ]);

    test('a game is with people when another person sat in it at the start, even if a bot took the seat', function () {
        played($this->player, withPeople: true);
        $botsOnly = played($this->player);
        // A person whose seat a bot held at the end is still the player, not another person.
        $botsOnly->update(['held_by_bot' => true]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.people.games', 1)
            ->where('statistics.bots.games', 1));
    });

    test('a game left early counts as played but never as won', function () {
        played($this->player, ['placement' => 1, 'left_early' => true]);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 2)
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.leftEarly', 1)
            ->where('points.bots.recent.0.isWin', false)
            ->where('points.bots.recent.0.leftEarly', true)
            ->where('points.bots.recent.1.isWin', true));
    });

    test('a team that wins and then loses without a score has one win, no streak and no points', function () {
        registerGames(SharedResultGame::class);
        foreach ([SharedResultGame::createFinished(1, now()->subMinute()), SharedResultGame::createFinished(2)] as $game) {
            $game->seats[0]->update(['user_id' => $this->player->id]);
        }

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 2)
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.streak', 0)
            ->where('points.bots', null));
    });

    test('a shared first place is a win', function () {
        $seat = played($this->player, ['placement' => 1]);
        $seat->game->seats[1]->update(['placement' => 1]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.streak', 1));
    });

    test('the winning streak counts back from the newest game and stops at anything but a win', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 2]);
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page->where('statistics.bots.streak', 2));
    });

    test('a game left early breaks the streak', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 1, 'left_early' => true]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page->where('statistics.bots.streak', 0));
    });

    test('people and bot games keep separate streaks', function () {
        played($this->player, ['placement' => 1], withPeople: true);
        played($this->player, ['placement' => 3]);
        played($this->player, ['placement' => 1], withPeople: true);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.people.streak', 2)
            ->where('statistics.bots.streak', 1));
    });

    test('the favourite vehicle has the most cars over the split, leaves taxis out and breaks ties by type order', function () {
        played($this->player, ['cars_by_type' => ['taxi' => 20, 'ferry' => 4, '3' => 2]]);
        played($this->player, ['cars_by_type' => ['3' => 2, 'bike' => 1]]);
        played($this->player, ['cars_by_type' => ['8' => 9]], withPeople: true);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('details.bots.favouriteType', ['type' => '3', 'cars' => 4])
            ->where('details.people.favouriteType', ['type' => '8', 'cars' => 9]));
    });

    test('a player who paid with taxis only has no favourite vehicle', function () {
        played($this->player, ['cars_by_type' => ['taxi' => 6]]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page->where('details.bots.favouriteType', null));
    });

    test('trips are summed and the longest route is the longest of any game in the split', function () {
        played($this->player, ['trips_completed' => 3, 'trips_missed' => 1, 'longest_route' => 9]);
        played($this->player, ['trips_completed' => 1, 'trips_missed' => 2, 'longest_route' => 12], withPeople: true);
        played($this->player, ['trips_completed' => 0, 'trips_missed' => 0, 'longest_route' => 5]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('details.bots.tripsCompleted', 3)
            ->where('details.bots.tripsMissed', 1)
            ->where('details.bots.longestRoute', 9)
            ->where('details.people.longestRoute', 12));
    });

    test('points over time are the last 20 games of the split, oldest first, by date', function () {
        foreach (range(1, 22) as $score) {
            played($this->player, ['score' => $score, 'finished_at' => now()->subDays(30 - $score)]);
        }

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->has('points.bots.recent', 20)
            ->where('points.bots.recent.0', ['date' => now()->subDays(27)->format(now()->subDays(27)->isCurrentYear() ? 'j M' : 'j M Y'), 'score' => 3, 'placement' => 2, 'isWin' => false, 'leftEarly' => false])
            ->where('points.bots.recent.19.score', 22));
    });

    test('the map counts every claim of every finished game, in both splits', function () {
        played($this->player, ['claimed_routes' => ['aspero-kopstadso', 'aspero-saltholmen']]);
        played($this->player, ['claimed_routes' => ['aspero-kopstadso']], withPeople: true);
        played($this->player, ['claimed_routes' => ['a-route-no-map-has']]);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('details.claims', ['aspero-kopstadso' => 2, 'aspero-saltholmen' => 1])
            ->has('details.map.stations')
            ->has('details.map.routes', 86));
    });

    test('points leave out seats without a score and are null when no game of the split has one', function () {
        played($this->player, ['score' => null]);
        played($this->player, ['score' => -7]);
        played($this->player, ['score' => null], withPeople: true);
        // More newer seats without a score than the points over time show.
        foreach (range(1, 20) as $ignored) {
            played($this->player, ['score' => null]);
        }

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 22)
            ->where('points.bots.total', -7)
            ->where('points.bots.best', -7)
            ->has('points.bots.recent', 1)
            ->where('statistics.people.games', 1)
            ->where('points.people', null));
    });

    test('dates have the year only when it is not the current one', function () {
        $this->travelTo('2026-01-10 12:00:00');
        played($this->player, ['finished_at' => '2025-12-30 12:00:00']);
        played($this->player, ['finished_at' => '2026-01-03 12:00:00']);

        $this->actingAs($this->player)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('points.bots.recent.0.date', '30 Dec 2025')
            ->where('points.bots.recent.1.date', '3 Jan')
            ->where('games.0.lastPlayed', '3 Jan'));

        $this->player->forceFill(['locale' => 'sv'])->save();
        $this->get(route('profile'))->assertInertia(fn ($page) => $page->where('points.bots.recent.0.date', '30 dec 2025'));
    });
});

describe('several games', function () {
    beforeEach(function () {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class);
    });

    test('the common view counts every game together and lists each, latest played first', function () {
        $this->travelTo('2026-06-15 12:00:00');
        played($this->player, ['placement' => 1], gameKey: PublicCounterGame::KEY);
        played($this->player, ['placement' => 2], withPeople: true);
        played($this->player, ['placement' => 1], gameKey: PublicCounterGame::KEY);
        played($this->player, ['placement' => 1]);
        $today = now()->format('j M');

        expect(gameProps($this->player))->toBe([
            'games' => [
                [
                    'slug' => 'destination-goteborg', 'name' => 'Destination Göteborg', 'lastPlayed' => $today,
                    'people' => ['games' => 1, 'wins' => 0], 'bots' => ['games' => 1, 'wins' => 1],
                ],
                [
                    'slug' => 'public-counter', 'name' => 'Public Counter', 'lastPlayed' => $today,
                    'people' => ['games' => 0, 'wins' => 0], 'bots' => ['games' => 2, 'wins' => 2],
                ],
            ],
            'selected' => null,
            'statistics' => [
                'people' => ['games' => 1, 'wins' => 0, 'leftEarly' => 0, 'streak' => 0],
                'bots' => ['games' => 3, 'wins' => 3, 'leftEarly' => 0, 'streak' => 3],
            ],
            'points' => null,
            'details' => null,
            'detailsFailed' => false,
        ]);
    });

    test('games are ordered by when they finished, not by when their seats were made', function () {
        played($this->player, ['placement' => 1, 'finished_at' => now()->addHour()]);
        played($this->player, ['placement' => 2], gameKey: PublicCounterGame::KEY);

        $props = gameProps($this->player);

        expect(array_column($props['games'], 'slug'))->toBe(['destination-goteborg', 'public-counter'])
            ->and($props['statistics']['bots']['streak'])->toBe(1);
    });

    test('a chosen game counts its own seats only', function () {
        played($this->player, ['score' => 5, 'placement' => 1], gameKey: PublicCounterGame::KEY);
        played($this->player, ['score' => 40, 'placement' => 2]);
        played($this->player, ['score' => 8, 'placement' => 1], withPeople: true, gameKey: PublicCounterGame::KEY);
        played($this->player, ['score' => 6, 'placement' => 1], gameKey: PublicCounterGame::KEY);

        $counter = gameProps($this->player, ['game' => 'public-counter']);
        $destination = gameProps($this->player, ['game' => 'destination-goteborg']);

        expect($counter['selected'])->toBe(['slug' => 'public-counter', 'name' => 'Public Counter'])
            // A loss in another game between the two does not break the streak.
            ->and($counter['statistics']['bots'])->toBe(['games' => 2, 'wins' => 2, 'leftEarly' => 0, 'streak' => 2])
            ->and($counter['points']['bots']['total'])->toBe(11)
            ->and($counter['points']['people']['total'])->toBe(8)
            // Its seats oldest first, each with the number of other people.
            ->and($counter['details'])->toBe(['scores' => [5, 8, 6], 'others' => [0, 1, 0]])
            ->and($destination['selected']['slug'])->toBe('destination-goteborg')
            ->and($destination['statistics']['bots'])->toBe(['games' => 1, 'wins' => 0, 'leftEarly' => 0, 'streak' => 0])
            ->and($destination['points']['bots']['total'])->toBe(40)
            ->and($destination['details']['bots']['games'])->toBe(1)
            ->and($destination['games'])->toBe($counter['games']);
    });

    test('the only played game is shown whatever the address asks for', function (mixed $asked) {
        played($this->player, gameKey: PublicCounterGame::KEY);

        expect(gameProps($this->player, ['game' => $asked]))->toBe(gameProps($this->player))
            ->and(gameProps($this->player, ['game' => 'destination-goteborg']))->toBe(gameProps($this->player))
            ->and(gameProps($this->player)['selected']['slug'])->toBe('public-counter');
    })->with('unusable games');

    test('an address with an unusable game gives the common view', function (mixed $asked) {
        played($this->player);
        played($this->player, gameKey: PublicCounterGame::KEY);

        expect(gameProps($this->player, ['game' => $asked]))->toBe(gameProps($this->player))
            ->and(gameProps($this->player)['selected'])->toBeNull();
    })->with('unusable games');

    test('a registered game that the player has not played cannot be chosen', function () {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class, CounterGame::class);
        $this->player->update(['has_beta_access' => true]);
        played($this->player);
        played($this->player, gameKey: PublicCounterGame::KEY);

        expect(gameProps($this->player, ['game' => 'counter-game']))->toBe(gameProps($this->player));
    });

    test('a player without games gets the empty view whatever the address asks for', function (mixed $asked) {
        expect(gameProps($this->player, ['game' => $asked]))->toBe(gameProps($this->player))
            ->and(gameProps($this->player, ['game' => 'destination-goteborg']))->toBe(gameProps($this->player))
            ->and(gameProps($this->player)['games'])->toBe([]);
    })->with('unusable games');

    test('details that fail are reported and leave the rest of the page as it is', function () {
        Exceptions::fake();
        played($this->player);
        played($this->player, ['score' => 12], gameKey: PublicCounterGame::KEY);
        $working = gameProps($this->player, ['game' => 'public-counter']);
        app()->instance(PublicCounterGame::class, new PublicCounterGame(isFailing: true));

        expect(gameProps($this->player, ['game' => 'public-counter']))->toBe([...$working, 'details' => null, 'detailsFailed' => true]);
        Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The counts cannot be read.');
    });

    test('the latest flight is of the latest game in either split', function (bool $isLatestWithPeople) {
        // Each flight needs its claims in the event log.
        $earlier = played($this->player, ['longest_route' => 2], withPeople: ! $isLatestWithPeople);
        $latest = played($this->player, ['longest_route' => 2], withPeople: $isLatestWithPeople);

        foreach (['stenpiren-jarntorget' => $earlier, 'jarntorget-vasaplatsen' => $latest] as $routeId => $seat) {
            $seat->game->events()->create([
                'sequence' => 1, 'version' => 1, 'type' => 'route_claimed', 'public' => ['seat' => 0, 'routeId' => $routeId], 'private' => [],
            ]);
        }

        expect(gameProps($this->player)['details']['flight']['routes'][0]['id'])->toBe('jarntorget-vasaplatsen');
    })->with(['with people' => true, 'against bots' => false]);

    test('a player with 1,000 finished games of two games takes one query and stays fast', function (array $query, int $games, ?int $claims) {
        $rows = collect(range(1, 1000))->map(fn (int $index) => ['id' => (string) Str::uuid(), 'index' => $index]);
        DB::table('games')->insert($rows->map(fn ($row) => [
            'id' => $row['id'], 'board_game_key' => $row['index'] <= 500 ? 'destination-goteborg' : PublicCounterGame::KEY,
            'map_version' => 1, 'status' => 'finished', 'version' => 9, 'created_at' => now(), 'updated_at' => now(),
        ])->all());
        foreach ($rows->chunk(250) as $chunk) {
            DB::table('game_seats')->insert($chunk->flatMap(fn ($row) => [
                [
                    'game_id' => $row['id'], 'seat' => 0, 'name' => 'Åsa', 'user_id' => $this->player->id, 'score' => $row['index'] % 90,
                    'placement' => $row['index'] % 3 + 1, 'trips_completed' => 2, 'trips_missed' => 1, 'longest_route' => 7,
                    'cars_by_type' => json_encode(['1' => 4, 'taxi' => 2]), 'claimed_routes' => json_encode(['aspero-kopstadso', 'aspero-saltholmen']),
                    'left_early' => $row['index'] % 17 === 0, 'finished_at' => now()->addMinutes($row['index']),
                ],
                ['game_id' => $row['id'], 'seat' => 1, 'name' => 'Anna', 'bot_level' => $row['index'] % 2 === 0 ? 'easy' : null, 'user_id' => null],
            ])->values()->map(fn ($seat) => [
                'user_id' => null, 'score' => null, 'placement' => null, 'trips_completed' => null, 'trips_missed' => null,
                'longest_route' => null, 'cars_by_type' => null, 'claimed_routes' => null, 'left_early' => false, 'finished_at' => null,
                'bot_level' => null, ...$seat,
            ])->all());
        }
        $this->actingAs($this->player);

        DB::enableQueryLog();
        $response = $this->get(route('profile', $query));
        $seatQueries = collect(DB::getQueryLog())->filter(fn ($query) => str_contains($query['query'], 'game_seats'));
        // The fastest of three, so that a busy machine does not fail a fast page.
        $milliseconds = min(array_map(function () use ($query) {
            $started = hrtime(true);
            $this->get(route('profile', $query));

            return (hrtime(true) - $started) / 1e6;
        }, range(1, 3)));

        $response->assertInertia(fn ($page) => $page
            ->where('statistics.people.games', $games / 2)
            ->where('statistics.bots.games', $games / 2));
        expect(Arr::get($response->inertiaProps(), 'details.claims.aspero-kopstadso'))->toBe($claims)
            ->and($seatQueries)->toHaveCount(1)
            ->and($milliseconds)->toBeLessThan(300);
    })->with([
        'the common view' => [[], 1000, null],
        'one game' => [['game' => 'destination-goteborg'], 500, 500],
    ]);
});

describe('a hidden beta game', function () {
    beforeEach(function () {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class, CounterGame::class);
        $this->player->forceFill(['profile_is_public' => true, 'has_beta_access' => true])->save();
        $this->visitor = User::factory()->create();
        $this->tester = User::factory()->betaTester()->create();
    });

    test('it is in no list, total, streak or address for a visitor without access', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 1], gameKey: PublicCounterGame::KEY);
        $before = gameProps($this->visitor, player: $this->player);
        played($this->player, ['placement' => 3], gameKey: CounterGame::KEY);

        expect($before['statistics']['bots']['streak'])->toBe(2)
            ->and(gameProps($this->visitor, player: $this->player))->toBe($before)
            ->and(gameProps($this->visitor, ['game' => 'counter-game'], $this->player))->toBe($before);
    });

    test('a visitor with beta access sees it, without details of its own', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['score' => 3, 'placement' => 3], gameKey: CounterGame::KEY);

        $common = gameProps($this->tester, player: $this->player);
        $counter = gameProps($this->tester, ['game' => 'counter-game'], $this->player);

        expect(array_column($common['games'], 'slug'))->toBe(['counter-game', 'destination-goteborg'])
            ->and($common['statistics']['bots'])->toBe(['games' => 2, 'wins' => 1, 'leftEarly' => 0, 'streak' => 0])
            ->and($counter['selected'])->toBe(['slug' => 'counter-game', 'name' => 'Counter Game'])
            ->and($counter['points']['bots']['total'])->toBe(3)
            ->and($counter['details'])->toBeNull()
            ->and($counter['detailsFailed'])->toBeFalse();
    });

    test('a player with only beta games looks like a player with none', function () {
        $empty = gameProps($this->visitor, player: $this->player);
        played($this->player, gameKey: CounterGame::KEY);

        expect(gameProps($this->visitor, player: $this->player))->toBe($empty)
            ->and(gameProps($this->visitor, ['game' => 'counter-game'], $this->player))->toBe($empty)
            ->and(gameProps($this->tester, player: $this->player)['selected']['slug'])->toBe('counter-game');
    });
});

describe('guest statistics', function () {
    beforeEach(function () {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class, CounterGame::class);
        $this->hash = hash('sha256', 'guest');
        $this->guest = ['user_id' => null, 'guest_hash' => $this->hash];
    });

    test('only the seats of that guest count, not those of another guest, an account or a bot', function () {
        $own = played($this->player, [...$this->guest, 'placement' => 1]);
        played($this->player, ['user_id' => null, 'guest_hash' => hash('sha256', 'another guest'), 'placement' => 1]);
        played($this->player, ['placement' => 1]);
        $own->game->seats[1]->update(['score' => 99, 'placement' => 1, 'finished_at' => now()]);

        $result = app(SummarizeGames::class)->handle($this->hash, null);

        expect($result['summary']['statistics']['bots'])->toMatchArray(['games' => 1, 'wins' => 1])
            ->and($result['summary']['statistics']['people']['games'])->toBe(0)
            ->and($result['points']['bots']['total'])->toBe(40);
    });

    test('two board games count together and are listed apart, and a slug shows that game only', function () {
        played($this->player, [...$this->guest, 'score' => 30]);
        played($this->player, [...$this->guest, 'score' => 50], gameKey: PublicCounterGame::KEY);

        $all = app(SummarizeGames::class)->handle($this->hash, null);
        $one = app(SummarizeGames::class)->handle($this->hash, null, 'destination-goteborg');

        expect($all['summary']['statistics']['bots']['games'])->toBe(2)
            ->and(array_column($all['summary']['games'], 'bots'))->toBe([['games' => 1, 'wins' => 0], ['games' => 1, 'wins' => 0]])
            ->and($all['shown'])->toBeNull()
            ->and($one['summary']['statistics']['bots']['games'])->toBe(1)
            ->and($one['points']['bots']['total'])->toBe(30);
    });

    test('a beta game is in no list or total', function () {
        played($this->player, $this->guest);
        played($this->player, $this->guest, gameKey: CounterGame::KEY);

        $result = app(SummarizeGames::class)->handle($this->hash, null);

        expect(array_column($result['summary']['games'], 'slug'))->toBe(['destination-goteborg'])
            ->and($result['summary']['statistics']['bots']['games'])->toBe(1);
    });

    test('a hash with no seats gives the empty result', function () {
        played($this->player);

        $result = app(SummarizeGames::class)->handle($this->hash, null);

        expect($result['summary']['games'])->toBe([])
            ->and($result['summary']['statistics']['people']['games'])->toBe(0)
            ->and($result['summary']['statistics']['bots']['games'])->toBe(0)
            ->and($result['points'])->toBeNull()
            ->and($result['shown'])->toBeNull();
    });
});

describe('pages and privacy', function () {
    test('guests are sent to log in for the own profile', function () {
        $this->get(route('profile'))->assertRedirect(route('login'));
    });

    test('the owner sees their own profile at /profile', function () {
        $this->actingAs($this->player)->get(route('profile'))->assertOk()->assertInertia(fn ($page) => $page
            ->component('players/show')
            ->where('player', ['handle' => 'Åsa', 'avatar' => $this->player->avatar])
            ->where('isOwner', true)
            ->where('isPublic', false));
    });

    test('an account without a handle chooses one before its profile', function () {
        $this->actingAs(User::factory()->withoutHandle()->create())->get(route('profile'))->assertRedirect(route('handle.create'));
    });

    test('a public profile is shown to anyone, without real name, email, opponents or game ids, and kept from search engines', function (array $query, int $games, array $detailKeys) {
        registerGames(DestinationGoteborg::class, PublicCounterGame::class);
        $this->player->forceFill(['profile_is_public' => true])->save();
        $other = played($this->player, withPeople: true, gameKey: PublicCounterGame::KEY);
        $seat = played($this->player, ['claimed_routes' => ['aspero-kopstadso']], withPeople: true);

        $response = $this->get(route('players.show', ['handle' => 'Åsa', ...$query]));

        $response->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('<meta name="robots" content="noindex, nofollow">', false)
            ->assertInertia(fn ($page) => $page
                ->component('players/show')
                ->where('player.handle', 'Åsa')
                ->where('isOwner', false)
                ->where('statistics.people.games', $games));
        $page = json_encode($response->viewData('page'), JSON_UNESCAPED_UNICODE);
        expect($page)->not->toContain('Åsa Realname')
            ->not->toContain('asa@example.com')
            ->not->toContain('Opponent Olle')
            ->not->toContain($seat->game_id)
            ->not->toContain($other->game_id)
            ->not->toContain('"id":'.$seat->id.',')
            ->not->toContain('"id":'.$other->id.',');
        $details = $response->inertiaProps('details') ?? [];
        expect(array_keys($details))->toBe($detailKeys);
        foreach (Arr::only($details, ['people', 'bots']) as $split) {
            expect(array_keys($split))->toBe(['games', 'tripsCompleted', 'tripsMissed', 'longestRoute', 'favouriteType']);
        }
    })->with([
        'the common view' => [[], 2, []],
        'one game' => [['game' => 'destination-goteborg'], 1, ['people', 'bots', 'claims', 'flight', 'map']],
    ]);

    test('the avatar of a beta game is shown only to those who may see the game', function () {
        registerBetaAvatar();
        $this->player->forceFill(['profile_is_public' => true, 'avatar' => 'configurable-game/token'])->save();
        $address = route('players.show', 'Åsa');

        $this->get($address)->assertOk()->assertDontSee('configurable-game')->assertInertia(fn ($page) => $page->where('player.avatar', null));
        $this->actingAs(User::factory()->create())->get($address)->assertInertia(fn ($page) => $page->where('player.avatar', null));
        $this->actingAs(User::factory()->betaTester()->create())->get($address)
            ->assertInertia(fn ($page) => $page->where('player.avatar', 'configurable-game/token'));
    });

    test('a handle is found however it is written, with å ä ö percent-encoded', function () {
        $this->player->forceFill(['profile_is_public' => true])->save();

        expect(route('players.show', 'Åsa'))->toEndWith('/players/%C3%85sa');
        $this->get('/players/%C3%A5SA')->assertOk()->assertInertia(fn ($page) => $page->where('player.handle', 'Åsa'));
        $this->get('/players/asa')->assertNotFound();
    });

    test('a private profile is not found by anyone but its owner', function () {
        played($this->player);

        $this->get(route('players.show', 'Åsa'))->assertNotFound();
        $this->actingAs(User::factory()->create())->get(route('players.show', 'Åsa'))->assertNotFound();
    });

    test('the owner sees their own private profile, marked as such and kept from search engines', function () {
        $this->actingAs($this->player)->get(route('players.show', 'åsa'))
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertInertia(fn ($page) => $page
                ->component('players/show')
                ->where('isOwner', true)
                ->where('isPublic', false));
    });

    test('an unknown handle and the old address of a released handle are not found', function () {
        $this->player->forceFill(['profile_is_public' => true])->save();
        app(ChangeHandle::class)->handle($this->player, 'Berit');

        $this->get(route('players.show', 'nobody'))->assertNotFound();
        $this->get(route('players.show', 'Åsa'))->assertNotFound();
        $this->get(route('players.show', 'Berit'))->assertOk();
    });
});

it('returns 429 after 60 public pages in a minute from one network', function () {
    $this->freezeTime();

    foreach (range(1, 60) as $ignored) {
        $this->get(route('players.show', 'ingen-alls'))->assertNotFound();
    }

    $this->get(route('players.show', 'ingen-alls'))->assertTooManyRequests();
    $this->get(route('destination-goteborg.flights.show', 'ingen-alls'))->assertTooManyRequests();
    $this->get(route('destination-goteborg.how-to-play'))->assertTooManyRequests();
});

it('leaves the profile for the browser to draw, unlike other pages', function () {
    config(['inertia.ssr.ensure_bundle_exists' => false]);
    // Every address, because a dev server that happens to run renders at another one.
    Http::fake(['*' => Http::response(['head' => [], 'body' => '<p>Drawn by the server</p>'])]);
    $this->actingAs($this->player);

    foreach ([route('profile'), route('players.show', ['handle' => $this->player->handle])] as $address) {
        $this->get($address)->assertOk()->assertDontSee('Drawn by the server', false);
    }

    $this->get(route('lobby'))->assertOk()->assertSee('Drawn by the server', false);
});
