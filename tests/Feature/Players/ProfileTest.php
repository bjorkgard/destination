<?php

use App\Actions\Players\ChangeHandle;
use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    $this->withoutVite();
    $this->freezeSecond();
    $this->player = User::factory()->create(['name' => 'Åsa Realname', 'email' => 'asa@example.com', 'handle' => 'Åsa']);
});

/**
 * A game the player finished, against a bot or with another person. Each one finishes a minute after the one before.
 *
 * @param  array<string, mixed>  $result
 */
function played(User $user, array $result = [], bool $withPeople = false): GameSeat
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Finished]);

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

describe('statistics', function () {
    test('a new player has no games in either split', function () {
        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->component('players/show')
            ->where('statistics.people.games', 0)
            ->where('statistics.bots.games', 0)
            ->where('statistics.bots.bestScore', null)
            ->where('statistics.bots.favouriteType', null)
            ->where('claims', []));
    });

    test('headline numbers count finished games only, per split', function () {
        played($this->player, ['score' => 30, 'placement' => 1]);
        played($this->player, ['score' => -5, 'placement' => 3]);
        played($this->player, ['score' => 70, 'placement' => 2], withPeople: true);
        $unfinished = Game::factory()->withBots(BotLevel::Easy)->create(['status' => GameStatus::Playing]);
        $unfinished->seats[0]->update(['user_id' => $this->player->id]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 2)
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.totalPoints', 25)
            ->where('statistics.bots.bestScore', 30)
            ->where('statistics.people.games', 1)
            ->where('statistics.people.wins', 0)
            ->where('statistics.people.totalPoints', 70)
            ->where('statistics.people.bestScore', 70));
    });

    test('a finished seat of another game changes nothing', function () {
        played($this->player, ['score' => 30, 'claimed_routes' => ['stenpiren-jarntorget']]);
        $profile = $this->actingAs($this->player)->get(route('dashboard'))->inertiaProps();

        // The latest seat with a longest route, so it would take the top of the page as well.
        $other = played($this->player, ['score' => 99, 'placement' => 1, 'longest_route' => 9, 'claimed_routes' => ['jarntorget-vasaplatsen']], withPeople: true);
        $other->game->update(['board_game_key' => 'counter-game']);

        expect($profile['statistics']['bots']['games'])->toBe(1)
            ->and(Arr::only($this->get(route('dashboard'))->inertiaProps(), ['statistics', 'claims', 'flight']))
            ->toBe(Arr::only($profile, ['statistics', 'claims', 'flight']));
    });

    test('a game is with people when another person sat in it at the start, even if a bot took the seat', function () {
        played($this->player, withPeople: true);
        $botsOnly = played($this->player);
        // A person whose seat a bot held at the end is still the player, not another person.
        $botsOnly->update(['held_by_bot' => true]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.people.games', 1)
            ->where('statistics.bots.games', 1));
    });

    test('a game left early counts as played but never as won', function () {
        played($this->player, ['placement' => 1, 'left_early' => true]);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.games', 2)
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.leftEarly', 1)
            ->where('statistics.bots.recent.0.isWin', false)
            ->where('statistics.bots.recent.0.leftEarly', true)
            ->where('statistics.bots.recent.1.isWin', true));
    });

    test('a shared first place is a win', function () {
        $seat = played($this->player, ['placement' => 1]);
        $seat->game->seats[1]->update(['placement' => 1]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.wins', 1)
            ->where('statistics.bots.streak', 1));
    });

    test('the winning streak counts back from the newest game and stops at anything but a win', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 2]);
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('statistics.bots.streak', 2));
    });

    test('a game left early breaks the streak', function () {
        played($this->player, ['placement' => 1]);
        played($this->player, ['placement' => 1, 'left_early' => true]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('statistics.bots.streak', 0));
    });

    test('people and bot games keep separate streaks', function () {
        played($this->player, ['placement' => 1], withPeople: true);
        played($this->player, ['placement' => 3]);
        played($this->player, ['placement' => 1], withPeople: true);
        played($this->player, ['placement' => 1]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.people.streak', 2)
            ->where('statistics.bots.streak', 1));
    });

    test('the favourite vehicle has the most cars over the split, leaves taxis out and breaks ties by type order', function () {
        played($this->player, ['cars_by_type' => ['taxi' => 20, 'ferry' => 4, '3' => 2]]);
        played($this->player, ['cars_by_type' => ['3' => 2, 'bike' => 1]]);
        played($this->player, ['cars_by_type' => ['8' => 9]], withPeople: true);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.favouriteType', ['type' => '3', 'cars' => 4])
            ->where('statistics.people.favouriteType', ['type' => '8', 'cars' => 9]));
    });

    test('a player who paid with taxis only has no favourite vehicle', function () {
        played($this->player, ['cars_by_type' => ['taxi' => 6]]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('statistics.bots.favouriteType', null));
    });

    test('trips are summed and the longest route is the longest of any game in the split', function () {
        played($this->player, ['trips_completed' => 3, 'trips_missed' => 1, 'longest_route' => 9]);
        played($this->player, ['trips_completed' => 1, 'trips_missed' => 2, 'longest_route' => 12], withPeople: true);
        played($this->player, ['trips_completed' => 0, 'trips_missed' => 0, 'longest_route' => 5]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('statistics.bots.tripsCompleted', 3)
            ->where('statistics.bots.tripsMissed', 1)
            ->where('statistics.bots.longestRoute', 9)
            ->where('statistics.people.longestRoute', 12));
    });

    test('points over time are the last 20 games of the split, oldest first, by date', function () {
        foreach (range(1, 22) as $score) {
            played($this->player, ['score' => $score, 'finished_at' => now()->subDays(30 - $score)]);
        }

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->has('statistics.bots.recent', 20)
            ->where('statistics.bots.recent.0', ['date' => now()->subDays(27)->format('j M'), 'score' => 3, 'placement' => 2, 'isWin' => false, 'leftEarly' => false])
            ->where('statistics.bots.recent.19.score', 22));
    });

    test('the map counts every claim of every finished game, in both splits', function () {
        played($this->player, ['claimed_routes' => ['aspero-kopstadso', 'aspero-saltholmen']]);
        played($this->player, ['claimed_routes' => ['aspero-kopstadso']], withPeople: true);
        played($this->player, ['claimed_routes' => ['a-route-no-map-has']]);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('claims', ['aspero-kopstadso' => 2, 'aspero-saltholmen' => 1])
            ->has('map.stations')
            ->has('map.routes', 86));
    });

    test('the statistics of a player with 1,000 finished games take one query and stay fast', function () {
        $rows = collect(range(1, 1000))->map(fn (int $index) => ['id' => (string) Str::uuid(), 'index' => $index]);
        DB::table('games')->insert($rows->map(fn ($row) => [
            'id' => $row['id'], 'map_version' => 1, 'status' => 'finished', 'version' => 9, 'created_at' => now(), 'updated_at' => now(),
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
        $started = hrtime(true);
        $response = $this->get(route('dashboard'));
        $milliseconds = (hrtime(true) - $started) / 1e6;
        $seatQueries = collect(DB::getQueryLog())->filter(fn ($query) => str_contains($query['query'], 'game_seats'));

        $response->assertInertia(fn ($page) => $page
            ->where('statistics.people.games', 500)
            ->where('statistics.bots.games', 500)
            ->where('claims.aspero-kopstadso', 1000));
        expect($seatQueries)->toHaveCount(1)
            ->and($milliseconds)->toBeLessThan(300);
    });
});

describe('pages and privacy', function () {
    test('guests are sent to log in for the own profile', function () {
        $this->get(route('dashboard'))->assertRedirect(route('login'));
    });

    test('the owner sees their own profile at the dashboard', function () {
        $this->actingAs($this->player)->get(route('dashboard'))->assertOk()->assertInertia(fn ($page) => $page
            ->component('players/show')
            ->where('player', ['handle' => 'Åsa', 'avatar' => $this->player->avatar->value])
            ->where('isOwner', true)
            ->where('isPublic', false));
    });

    test('an account without a handle chooses one before its profile', function () {
        $this->actingAs(User::factory()->withoutHandle()->create())->get(route('dashboard'))->assertRedirect(route('handle.create'));
    });

    test('a public profile is shown to anyone, without real name, email, opponents or game ids, and kept from search engines', function () {
        $this->player->forceFill(['profile_is_public' => true])->save();
        $seat = played($this->player, ['claimed_routes' => ['aspero-kopstadso']], withPeople: true);

        $response = $this->get(route('players.show', 'Åsa'));

        $response->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('<meta name="robots" content="noindex, nofollow">', false)
            ->assertInertia(fn ($page) => $page
                ->component('players/show')
                ->where('player.handle', 'Åsa')
                ->where('isOwner', false)
                ->where('statistics.people.games', 1));
        $page = json_encode($response->viewData('page'), JSON_UNESCAPED_UNICODE);
        expect($page)->not->toContain('Åsa Realname')
            ->not->toContain('asa@example.com')
            ->not->toContain('Opponent Olle')
            ->not->toContain($seat->game_id)
            ->not->toContain('"id":'.$seat->id.',');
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
