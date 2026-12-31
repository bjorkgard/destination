<?php

use App\Enums\GameStage;
use App\Models\BoardGame;
use Illuminate\Cache\Lock;
use Illuminate\Console\Command;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\Fixtures\Games\BrokenGame;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\ExampleGame;
use Tests\Fixtures\Games\NotAGame;
use Tests\Fixtures\Games\OtherConfigurableGame;
use Tests\Fixtures\Games\UnbuildableGame;

/**
 * Register these manifest classes in config/games.php.
 */
function registerManifests(string ...$classes): void
{
    config(['games.manifests' => $classes]);
}

/**
 * Let the container give a configurable manifest with these values, and return its class.
 *
 * @param  class-string<ConfigurableGame>  $class
 * @param  array<string, mixed>  $values
 */
function configureManifest(array $values = [], string $class = ConfigurableGame::class): string
{
    app()->instance($class, new $class(...$values));

    return $class;
}

beforeEach(function () {
    $this->freezeSecond();
    registerManifests();
});

it('succeeds with an empty registry', function () {
    $this->artisan('games:sync')
        ->expectsOutputToContain('Synced 0 manifests: 0 created, 0 updated, 0 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    $this->assertDatabaseEmpty('board_games');
});

it('creates a row with every field of a new manifest', function () {
    registerManifests(ExampleGame::class);

    $this->artisan('games:sync')
        ->expectsOutputToContain('example-game: created')
        ->expectsOutputToContain('Synced 1 manifest: 1 created, 0 updated, 0 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    $this->assertDatabaseCount('board_games', 1);
    $this->assertDatabaseHas('board_games', [
        'key' => 'example-game',
        'slug' => 'example-game',
        'name' => 'Example Game',
        'description' => 'Race your friends across a small example board.',
        'version' => '1.0.0',
        'is_beta' => true,
        'retired_at' => null,
    ]);
});

it('keeps updated_at when the manifest is unchanged', function () {
    registerManifests(ExampleGame::class);
    $this->artisan('games:sync')->assertSuccessful();
    $before = BoardGame::sole()->updated_at;
    $this->travel(5)->seconds();

    $this->artisan('games:sync')
        ->expectsOutputToContain('example-game: unchanged')
        ->expectsOutputToContain('Synced 1 manifest: 0 created, 0 updated, 1 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    expect(BoardGame::sole()->updated_at)->toEqual($before);
});

it('updates the row and updated_at when the manifest changed', function (array $change, string $column, mixed $stored) {
    registerManifests(configureManifest());
    $this->artisan('games:sync')->assertSuccessful();
    $before = BoardGame::sole()->updated_at;
    $this->travel(5)->seconds();
    configureManifest($change);

    $this->artisan('games:sync')
        ->expectsOutputToContain('configurable-game: updated')
        ->expectsOutputToContain('Synced 1 manifest: 0 created, 1 updated, 0 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    $game = BoardGame::sole();
    expect($game->{$column})->toBe($stored)
        ->and($game->updated_at->greaterThan($before))->toBeTrue();
})->with([
    'name' => [['name' => 'Renamed Game'], 'name', 'Renamed Game'],
    'description' => [['description' => 'A new sentence.'], 'description', 'A new sentence.'],
    'beta' => [['stage' => GameStage::Beta], 'is_beta', true],
    'closed beta' => [['stage' => GameStage::ClosedBeta], 'is_beta', true],
    'version' => [['version' => '1.0.1'], 'version', '1.0.1'],
]);

it('rejects a version that is not SemVer X.Y.Z', function (string $version) {
    registerManifests(configureManifest(['version' => $version]));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[version.semver] '.ConfigurableGame::class)
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
})->with(['1.0', 'v1.0.0', '01.0.0', '1.0.0-beta', "1.0.0\n", '1234567890.0.0']);

it('rejects a version lower than the stored one', function () {
    BoardGame::factory()->create(['key' => 'configurable-game', 'slug' => 'configurable-game', 'version' => '1.0.0']);
    registerManifests(configureManifest(['version' => '0.9.0', 'name' => 'Renamed Game']));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[version.lower] '.ConfigurableGame::class)
        ->expectsOutputToContain('stored 1.0.0, manifest 0.9.0')
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    expect(BoardGame::sole())->version->toBe('1.0.0')->name->not->toBe('Renamed Game');
});

it('accepts a version equal to the stored one', function () {
    BoardGame::factory()->create(['key' => 'configurable-game', 'slug' => 'configurable-game', 'version' => '1.0.0']);
    registerManifests(configureManifest(['version' => '1.0.0']));

    $this->artisan('games:sync')->assertSuccessful();
});

it('rejects a lower version of a retired row that returns', function () {
    BoardGame::factory()->retired()->create(['key' => 'configurable-game', 'slug' => 'configurable-game', 'version' => '1.0.0']);
    registerManifests(configureManifest(['version' => '0.9.0']));

    $this->artisan('games:sync')->expectsOutputToContain('[version.lower]')->assertFailed();

    expect(BoardGame::sole())->version->toBe('1.0.0')->retired_at->not->toBeNull();
});

it('writes a lower version with --allow-downgrade', function () {
    BoardGame::factory()->create(['key' => 'configurable-game', 'slug' => 'configurable-game', 'version' => '1.0.0']);
    registerManifests(configureManifest(['version' => '0.9.0']));

    $this->artisan('games:sync --allow-downgrade')
        ->expectsOutputToContain('configurable-game: downgraded 1.0.0 -> 0.9.0')
        ->expectsOutputToContain('Synced 1 manifest: 0 created, 1 updated, 0 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    expect(BoardGame::sole()->version)->toBe('0.9.0');
});

it('leaves an equal version unchanged with --allow-downgrade', function () {
    registerManifests(configureManifest());
    $this->artisan('games:sync')->assertSuccessful();

    $this->artisan('games:sync --allow-downgrade')
        ->expectsOutputToContain('configurable-game: unchanged')
        ->doesntExpectOutputToContain('downgraded')
        ->assertSuccessful();
});

it('rejects a key or slug that two manifests share', function (array $other, string $code) {
    registerManifests(configureManifest(), configureManifest($other, OtherConfigurableGame::class));

    $this->artisan('games:sync')
        ->expectsOutputToContain("[{$code}] ".OtherConfigurableGame::class)
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
})->with([
    'key' => [['slug' => 'other-game'], 'key.duplicate'],
    'slug' => [['key' => 'other-game'], 'slug.duplicate'],
]);

it('rejects a slug that a stored row holds under another key', function (bool $retired, string $state) {
    BoardGame::factory()->create(['key' => 'holder', 'slug' => 'configurable-game', 'retired_at' => $retired ? now() : null]);
    registerManifests(configureManifest());

    $this->artisan('games:sync')
        ->expectsOutputToContain('[slug.taken] '.ConfigurableGame::class)
        ->expectsOutputToContain("held by key \"holder\" ({$state})")
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    expect(BoardGame::sole())->key->toBe('holder')->retired_at->toEqual($retired ? now() : null);
})->with([
    'missing from the registry' => [false, 'active'],
    'retired' => [true, 'retired'],
]);

it('rejects a slug that differs from the stored one', function () {
    BoardGame::factory()->create(['key' => 'configurable-game', 'slug' => 'configurable-game']);
    registerManifests(configureManifest(['slug' => 'new-slug']));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[slug.permanent] '.ConfigurableGame::class)
        ->assertFailed();

    expect(BoardGame::sole()->slug)->toBe('configurable-game');
});

it('rejects the reserved slug general', function () {
    registerManifests(configureManifest(['slug' => 'general']));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[slug.reserved] '.ConfigurableGame::class)
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
});

it('rejects an invalid field', function (array $values, string $code) {
    registerManifests(configureManifest($values));

    $this->artisan('games:sync')
        ->expectsOutputToContain("[{$code}] ".ConfigurableGame::class)
        ->expectsOutputToContain('Fix:')
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
})->with([
    'key not kebab-case' => [['key' => 'Configurable_Game'], 'key.format'],
    'slug not kebab-case' => [['slug' => 'configurable--game'], 'slug.format'],
    'empty name' => [['name' => ''], 'name.empty'],
    'whitespace name' => [['name' => "  \t"], 'name.empty'],
    'empty description' => [['description' => ''], 'description.empty'],
    'whitespace description' => [['description' => ' '], 'description.empty'],
    'unicode whitespace name' => [['name' => "\u{00A0}"], 'name.empty'],
    'long key' => [['key' => str_repeat('a', 65)], 'key.length'],
    'long slug' => [['slug' => str_repeat('a', 65)], 'slug.length'],
    'long name' => [['name' => str_repeat('ö', 101)], 'name.length'],
    'long description' => [['description' => str_repeat('a', 256)], 'description.length'],
    'invalid UTF-8 name' => [['name' => "\xff"], 'name.encoding'],
    'invalid UTF-8 description' => [['description' => "\xff"], 'description.encoding'],
    'long version' => [['version' => str_repeat('1', 33)], 'version.length'],
    'no players' => [['minPlayers' => 0], 'minPlayers.min'],
    'fewer max than min players' => [['minPlayers' => 3, 'maxPlayers' => 2], 'maxPlayers.below_min'],
    'more than 2 avatars' => [['avatars' => ['configurable-game/a' => 'A', 'configurable-game/b' => 'B', 'configurable-game/c' => 'C']], 'avatars.max'],
    'an avatar of another game' => [['avatars' => ['other-game/token' => 'Token']], 'avatars.format'],
    'an avatar without a namespace' => [['avatars' => ['token' => 'Token']], 'avatars.format'],
    'an avatar key not kebab-case' => [['avatars' => ['configurable-game/Red_Token' => 'Token']], 'avatars.format'],
    'a list of avatar keys' => [['avatars' => ['configurable-game/token']], 'avatars.format'],
    'an empty avatar label' => [['avatars' => ['configurable-game/token' => ' ']], 'avatars.empty'],
    'invalid UTF-8 avatar label' => [['avatars' => ['configurable-game/token' => "\xff"]], 'avatars.encoding'],
    'long avatar key' => [['avatars' => ['configurable-game/'.str_repeat('a', 238) => 'Token']], 'avatars.length'],
]);

it('accepts 2 avatars with the slug of the game and a label', function () {
    registerManifests(configureManifest(['avatars' => ['configurable-game/token' => 'Token', 'configurable-game/red-token-2' => 'Red token']]));

    $this->artisan('games:sync')->assertSuccessful();

    $this->assertDatabaseHas('board_games', ['key' => 'configurable-game']);
});

it('accepts a name of 100 characters in any script', function () {
    registerManifests(configureManifest(['name' => str_repeat('ö', 100)]));

    $this->artisan('games:sync')->assertSuccessful();

    expect(BoardGame::sole()->name)->toBe(str_repeat('ö', 100));
});

it('prints the failures of every manifest, then that nothing was written', function () {
    registerManifests(configureManifest(['version' => '1.0']), configureManifest(['key' => 'Other', 'slug' => 'other'], OtherConfigurableGame::class));

    expect(Artisan::call('games:sync'))->toBe(Command::FAILURE);

    expect(Artisan::output())->toMatch('/\[version\.semver\] '.preg_quote(ConfigurableGame::class).'.*\n.*\[key\.format\] '.preg_quote(OtherConfigurableGame::class).'.*\nNo changes written\./');
});

it('writes nothing when a later manifest fails', function () {
    registerManifests(configureManifest(), configureManifest(['key' => 'other-game', 'slug' => 'other-game', 'minPlayers' => 0], OtherConfigurableGame::class));

    $this->artisan('games:sync')->assertFailed();

    $this->assertDatabaseEmpty('board_games');
});

it('rejects a class that is not a manifest', function (string $class, string $code) {
    registerManifests($class);

    $this->artisan('games:sync')
        ->expectsOutputToContain("[{$code}] {$class}")
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
})->with([
    'not implementing the contract' => [NotAGame::class, 'class.contract'],
    'missing' => ['Tests\Fixtures\Games\MissingGame', 'class.missing'],
]);

it('rejects a manifest whose routes file is missing', function () {
    registerManifests(configureManifest(['routesFile' => '/nowhere/routes.php']));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[routes.missing] '.ConfigurableGame::class.': routes "/nowhere/routes.php" is not a file. Fix: create the file.')
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
});

it('reports a manifest that throws and still checks the others', function () {
    registerManifests(BrokenGame::class, configureManifest(['version' => '1.0'], OtherConfigurableGame::class));

    $this->artisan('games:sync')
        ->expectsOutputToContain('[manifest.error] '.BrokenGame::class.': '.RuntimeException::class)
        ->expectsOutputToContain('[version.semver] '.OtherConfigurableGame::class)
        ->assertFailed();

    $this->assertDatabaseEmpty('board_games');
});

it('rejects a config value that is not a list of class strings', function (mixed $manifests) {
    $stored = BoardGame::factory()->create();
    config(['games.manifests' => $manifests]);

    $this->artisan('games:sync')
        ->expectsOutputToContain('[config.invalid]')
        ->expectsOutputToContain('No changes written.')
        ->assertFailed();

    expect($stored->fresh()->retired_at)->toBeNull();
})->with([
    'missing' => [null],
    'a non-string entry' => [[ExampleGame::class, 42]],
]);

it('rolls back every write when the database fails', function () {
    $missing = BoardGame::factory()->create();
    $retired = BoardGame::factory()->retired()->create();
    registerManifests(ExampleGame::class, configureManifest());
    $writes = 0;
    BoardGame::saving(function () use (&$writes) {
        if (++$writes === 2) {
            throw new QueryException('sqlite', 'insert', [], new PDOException('disk full'));
        }
    });

    $this->artisan('games:sync')
        ->expectsOutputToContain('[db.write] No changes written (transaction rolled back); safe to re-run.')
        ->expectsOutputToContain(QueryException::class)
        ->doesntExpectOutputToContain('disk full')
        ->assertFailed();

    $this->assertDatabaseCount('board_games', 2);
    expect($missing->fresh()->retired_at)->toBeNull()
        ->and($retired->fresh()->retired_at)->toEqual($retired->retired_at);
});

it('keeps a row whose key left the registry and retires it', function (array $manifests) {
    $gone = BoardGame::factory()->create(['key' => 'gone-game', 'slug' => 'gone-game']);
    registerManifests(...$manifests);

    $this->artisan('games:sync')
        ->expectsOutputToContain('gone-game: retired')
        ->expectsOutputToContain(', 1 retired, 0 restored.')
        ->assertSuccessful();

    expect($gone->fresh()->retired_at)->not->toBeNull();
})->with([
    'with other manifests' => [[ExampleGame::class]],
    'with an empty registry' => [[]],
]);

it('retires a row only once', function () {
    $gone = BoardGame::factory()->create();
    $this->artisan('games:sync')->assertSuccessful();
    $retired = $gone->fresh();
    $this->travel(5)->seconds();

    $this->artisan('games:sync')
        ->expectsOutputToContain('Synced 0 manifests: 0 created, 0 updated, 0 unchanged, 0 retired, 0 restored.')
        ->assertSuccessful();

    expect($gone->fresh())->retired_at->toEqual($retired->retired_at)->updated_at->toEqual($retired->updated_at);
});

it('restores a retired row when its key returns', function (array $change) {
    BoardGame::factory()->retired()->create(['key' => 'configurable-game', 'slug' => 'configurable-game', 'name' => 'Configurable Game', 'description' => 'A game whose values the test chooses.']);
    registerManifests(configureManifest($change));

    $this->artisan('games:sync')
        ->expectsOutputToContain('configurable-game: restored')
        ->expectsOutputToContain('Synced 1 manifest: 0 created, 0 updated, 0 unchanged, 0 retired, 1 restored.')
        ->assertSuccessful();

    expect(BoardGame::sole()->retired_at)->toBeNull();
})->with([
    'unchanged' => [[]],
    'with changed fields' => [['name' => 'Renamed Game', 'version' => '1.1.0']],
]);

it('writes nothing while another sync holds the lock', function () {
    registerManifests(ExampleGame::class);
    Cache::lock('games:sync', 600)->get();

    $this->artisan('games:sync')
        ->expectsOutputToContain('[sync.locked] Another games:sync is running. Fix: wait for it to finish, then re-run; the lock of a killed run expires within 10 minutes.')
        ->assertExitCode(Command::FAILURE);

    $this->assertDatabaseEmpty('board_games');
});

it('forgets the failures of an earlier run in the same process', function () {
    config(['games.manifests' => null]);
    $this->artisan('games:sync')->expectsOutputToContain('[config.invalid]')->assertFailed();
    registerManifests();

    $this->artisan('games:sync')
        ->expectsOutputToContain('Synced 0 manifests: 0 created, 0 updated, 0 unchanged, 0 retired, 0 restored.')
        ->doesntExpectOutputToContain('[config.invalid]')
        ->assertSuccessful();
});

it('matches a stored key exactly, not as a number', function () {
    BoardGame::factory()->create(['key' => '1e3', 'slug' => 'one-e-three']);
    registerManifests(configureManifest(['key' => '1000', 'slug' => 'one-thousand']));

    $this->artisan('games:sync')
        ->expectsOutputToContain('1000: created')
        ->expectsOutputToContain('1e3: retired')
        ->assertSuccessful();

    expect(BoardGame::count())->toBe(2);
});

it('reports a manifest file that does not parse', function () {
    $class = 'Tests\Fixtures\Games\ParseErrorGame';
    $file = tempnam(sys_get_temp_dir(), 'parse-error-game');
    file_put_contents($file, '<?php class ParseErrorGame {');
    $loader = fn (string $name) => $name === $class ? require $file : null;
    spl_autoload_register($loader);
    registerManifests($class);

    try {
        $this->artisan('games:sync')
            ->expectsOutputToContain("[manifest.error] {$class}: ".ParseError::class)
            ->assertFailed();
    } finally {
        spl_autoload_unregister($loader);
        unlink($file);
    }
});

it('rethrows the database error with -v', function () {
    registerManifests(ExampleGame::class);
    BoardGame::saving(function () {
        throw new QueryException('sqlite', 'insert', [], new PDOException('disk full'));
    });

    $this->artisan('games:sync -v')->run();
})->throws(QueryException::class);

it('reports a committed sync whose lock release failed', function () {
    registerManifests(ExampleGame::class);
    $lock = Mockery::mock(Lock::class);
    $lock->shouldReceive('get')->andReturnUsing(function (Closure $callback) {
        $callback();

        throw new QueryException('sqlite', 'delete', [], new PDOException('gone'));
    });
    Cache::shouldReceive('lock')->andReturn($lock);

    $this->artisan('games:sync')
        ->expectsOutputToContain('[db.write] Changes were committed, but releasing the sync lock failed ('.QueryException::class.'). Fix: re-run games:sync once the lock expires (within 10 minutes) to confirm.')
        ->doesntExpectOutputToContain('rolled back')
        ->assertFailed();

    $this->assertDatabaseHas('board_games', ['key' => 'example-game']);
});

it('syncs with the database lock store of production', function () {
    config(['cache.default' => 'database']);
    registerManifests(ExampleGame::class);

    $this->artisan('games:sync')->assertSuccessful();

    $this->assertDatabaseCount('board_games', 1);
});

it('writes nothing while the database lock store is held', function () {
    config(['cache.default' => 'database']);
    registerManifests(ExampleGame::class);
    Cache::store('database')->lock('games:sync', 600)->get();

    $this->artisan('games:sync')->expectsOutputToContain('[sync.locked]')->assertFailed();

    $this->assertDatabaseEmpty('board_games');
});

it('passes the check when the catalog is in step, also while a sync holds the lock', function () {
    BoardGame::factory()->retired()->create();
    registerManifests(ExampleGame::class);
    $this->artisan('games:sync')->assertSuccessful();
    Cache::lock('games:sync', 600)->get();

    $this->artisan('games:sync --check')
        ->expectsOutputToContain('In step: 1 manifest.')
        ->assertSuccessful();
});

it('fails the check with each difference and writes nothing', function (array $rows, string ...$differences) {
    foreach ($rows as $row) {
        BoardGame::factory()->create([
            'slug' => $row['key'], 'name' => 'Configurable Game', 'description' => 'A game whose values the test chooses.', 'version' => '1.0.0', 'is_beta' => false, ...$row,
        ]);
    }

    registerManifests(configureManifest());
    $before = DB::table('board_games')->get()->all();
    $this->travel(5)->seconds();

    expect(Artisan::call('games:sync --check'))->toBe(Command::FAILURE);

    expect(explode("\n", trim(Artisan::output())))->toBe([...$differences, 'No changes written.'])
        ->and(DB::table('board_games')->get()->all())->toEqual($before);
})->with([
    'a missing row' => [[], '[row.missing] configurable-game: is registered but has no row in board_games. Fix: run games:sync.'],
    'a retired row' => [
        [['key' => 'configurable-game', 'retired_at' => '2026-12-01 12:00:00']],
        '[row.retired] configurable-game: is registered but its row in board_games is retired. Fix: run games:sync.',
    ],
    'an extra active row' => [
        [['key' => 'configurable-game'], ['key' => 'gone-game'], ['key' => 'retired-game', 'retired_at' => '2026-12-01 12:00:00']],
        '[row.extra] gone-game: has an active row in board_games but is not registered. Fix: run games:sync.',
    ],
    'changed values' => [
        [['key' => 'configurable-game', 'name' => 'Old "Name"', 'version' => '0.9.0', 'is_beta' => true]],
        '[row.changed] configurable-game: name is "Old \"Name\"" in board_games but "Configurable Game" in the manifest. Fix: run games:sync.',
        '[row.changed] configurable-game: version is "0.9.0" in board_games but "1.0.0" in the manifest. Fix: run games:sync.',
        '[row.changed] configurable-game: is_beta is true in board_games but false in the manifest. Fix: run games:sync.',
    ],
]);

it('fails the check as games:sync fails when a manifest or the config is wrong', function (mixed $manifests, string $code) {
    $stored = BoardGame::factory()->create(['key' => 'broken-game']);
    config(['games.manifests' => $manifests]);

    $this->artisan('games:sync --check')
        ->expectsOutputToContain($code)
        ->doesntExpectOutputToContain('[row.')
        ->assertFailed();

    expect($stored->fresh()->retired_at)->toBeNull();
})->with([
    'a manifest that throws' => [[BrokenGame::class], '[manifest.error] '.BrokenGame::class.': '.RuntimeException::class],
    'a manifest that cannot be built' => [[UnbuildableGame::class], '[manifest.error] '.UnbuildableGame::class],
    'a class that does not exist' => [['Tests\Fixtures\Games\MissingGame'], '[class.missing] Tests\Fixtures\Games\MissingGame'],
    'an invalid config' => [null, '[config.invalid]'],
]);

it('checks the catalog every hour and logs an error with the reason when it fails', function () {
    $check = collect(app(Schedule::class)->events())->sole(fn (Event $event) => str_ends_with((string) $event->command, 'games:sync --check'));
    $check->sendOutputTo($output = tempnam(sys_get_temp_dir(), 'games-sync-check'));
    file_put_contents($output, '[row.missing] configurable-game');
    Log::spy();

    try {
        $check->finish(app(), Command::SUCCESS);
        Log::shouldNotHaveReceived('error');

        $check->finish(app(), Command::FAILURE);
        Log::shouldHaveReceived('error')->once()->withArgs(fn (string $message) => str_contains($message, '[row.missing] configurable-game'));
    } finally {
        unlink($output);
    }

    expect($check->expression)->toBe('0 * * * *');
});
