<?php

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use App\Models\BoardGame;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Tests\Fixtures\Games\ConfigurableGame;
use Tests\Fixtures\Games\KeylessGame;
use Tests\Fixtures\Games\OtherConfigurableGame;
use Tests\Fixtures\Games\UnbuildableGame;

/**
 * Who of a guest, a user without beta access and a user with it may see the game.
 *
 * @return array{guest: bool, user: bool, tester: bool}
 */
function audienceOf(string $key): array
{
    $registry = app(GameRegistry::class);

    return [
        'guest' => $registry->isVisibleTo($key, null),
        'user' => $registry->isVisibleTo($key, User::factory()->create()),
        'tester' => $registry->isVisibleTo($key, User::factory()->betaTester()->create()),
    ];
}

/**
 * A manifest that can be keyed but throws when asked whether it is beta.
 */
function gameWithoutBetaFlag(): ConfigurableGame
{
    return new class extends ConfigurableGame
    {
        public function isBeta(): bool
        {
            throw new RuntimeException('The beta flag is not ready.');
        }
    };
}

const EVERYONE = ['guest' => true, 'user' => true, 'tester' => true];
const TESTERS = ['guest' => false, 'user' => false, 'tester' => true];
const NOBODY = ['guest' => false, 'user' => false, 'tester' => false];

it('shows a public game to everyone and a beta game only to users with beta access', function () {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(isBeta: true));
    config(['games.manifests' => [DestinationGoteborg::class, ConfigurableGame::class]]);

    expect(audienceOf('destination-goteborg'))->toBe(EVERYONE)
        ->and(audienceOf('configurable-game'))->toBe(TESTERS);
});

it('hides a game from everyone while its manifest cannot be read, and only that game', function (string $class) {
    config(['games.manifests' => [$class, DestinationGoteborg::class]]);

    expect(audienceOf('configurable-game'))->toBe(NOBODY)
        ->and(audienceOf('destination-goteborg'))->toBe(EVERYONE);
})->with([
    'a class that does not exist' => 'Tests\Fixtures\Games\MissingGame',
    'a manifest that cannot be built' => UnbuildableGame::class,
    'a manifest that throws for its key' => KeylessGame::class,
]);

it('hides a game from everyone while its manifest throws for the beta flag', function () {
    app()->instance(ConfigurableGame::class, gameWithoutBetaFlag());
    config(['games.manifests' => [ConfigurableGame::class, DestinationGoteborg::class]]);

    expect(audienceOf('configurable-game'))->toBe(NOBODY)
        ->and(audienceOf('destination-goteborg'))->toBe(EVERYONE);
});

it('shows a key that several manifests hold only to those whom all of them allow', function (bool $isFirstBeta) {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(isBeta: $isFirstBeta));
    app()->instance(OtherConfigurableGame::class, new OtherConfigurableGame(isBeta: ! $isFirstBeta));
    config(['games.manifests' => [ConfigurableGame::class, OtherConfigurableGame::class]]);

    expect(audienceOf('configurable-game'))->toBe(TESTERS);

    app()->instance($isFirstBeta ? ConfigurableGame::class : OtherConfigurableGame::class, gameWithoutBetaFlag());

    expect(audienceOf('configurable-game'))->toBe(NOBODY);
})->with(['the beta one first' => true, 'the public one first' => false]);

it('gives the visible keys as strings, also a key of digits', function () {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(key: '2048'));
    app()->instance(OtherConfigurableGame::class, new OtherConfigurableGame(isBeta: true));
    config(['games.manifests' => [ConfigurableGame::class, OtherConfigurableGame::class]]);

    expect(app(GameRegistry::class)->visibleKeys(null))->toBe(['2048'])
        ->and(app(GameRegistry::class)->visibleKeys(User::factory()->betaTester()->create()))->toBe(['2048', 'configurable-game']);
});

it('answers through the policy, as not found to those who may not see the game', function (string $ability) {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(isBeta: true));
    config(['games.manifests' => [DestinationGoteborg::class, ConfigurableGame::class]]);
    // Not stored: access never depends on a synced row.
    $public = new BoardGame(['key' => 'destination-goteborg']);
    $beta = new BoardGame(['key' => 'configurable-game']);

    expect(Gate::forUser(null)->allows($ability, $public))->toBeTrue()
        ->and(Gate::forUser(null)->inspect($ability, $beta)->status())->toBe(404)
        ->and(Gate::forUser(User::factory()->create())->inspect($ability, $beta)->status())->toBe(404)
        ->and(Gate::forUser(User::factory()->betaTester()->create())->allows($ability, $beta))->toBeTrue();
})->with(['view', 'play']);

it('lists the active rows whose manifest the user may see', function () {
    app()->instance(ConfigurableGame::class, new ConfigurableGame(isBeta: true));
    app()->instance(OtherConfigurableGame::class, new OtherConfigurableGame(key: 'retired-game'));
    config(['games.manifests' => [DestinationGoteborg::class, ConfigurableGame::class, OtherConfigurableGame::class]]);
    BoardGame::factory()->create(['key' => 'destination-goteborg']);
    // Stored as public before its manifest turned beta.
    BoardGame::factory()->create(['key' => 'configurable-game', 'is_beta' => false]);
    BoardGame::factory()->create(['key' => 'gone-game']);
    BoardGame::factory()->retired()->create(['key' => 'retired-game']);

    $keysFor = fn (?User $user) => BoardGame::query()->visibleTo($user)->orderBy('id')->pluck('key')->all();

    expect($keysFor(null))->toBe(['destination-goteborg'])
        ->and($keysFor(User::factory()->create()))->toBe(['destination-goteborg'])
        ->and($keysFor(User::factory()->betaTester()->create()))->toBe(['destination-goteborg', 'configurable-game']);
});
