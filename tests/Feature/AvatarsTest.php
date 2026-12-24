<?php

use App\Avatars\Avatars;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Tests\Fixtures\Games\ConfigurableGame;

const GENERAL_AVATARS = [
    'general/meeple', 'general/pawn', 'general/die', 'general/playing-card', 'general/domino', 'general/hourglass',
    'general/knight', 'general/rook', 'general/crown', 'general/coin', 'general/house', 'general/ship',
];

const DESTINATION_AVATARS = ['destination-goteborg/herring-gull', 'destination-goteborg/crane'];

/**
 * The keys that the user, or a guest, may pick, in the order of the chooser.
 *
 * @return list<string>
 */
function offeredAvatars(?User $user): array
{
    return array_column(app(Avatars::class)->options($user), 'value');
}

/**
 * The avatar of each user, in the order the users were made.
 *
 * @return list<string|null>
 */
function storedAvatars(): array
{
    return DB::table('users')->orderBy('id')->pluck('avatar')->all();
}

it('offers a guest the 12 general avatars first and then those of Destination Göteborg', function () {
    expect(offeredAvatars(null))->toBe([...GENERAL_AVATARS, ...DESTINATION_AVATARS]);
});

it('offers the avatars of a beta game only to a user with beta access', function () {
    registerBetaAvatar();
    $public = [...GENERAL_AVATARS, ...DESTINATION_AVATARS];

    expect(offeredAvatars(null))->toBe($public)
        ->and(offeredAvatars(User::factory()->create()))->toBe($public)
        ->and(offeredAvatars(User::factory()->betaTester()->create()))->toBe([...$public, 'configurable-game/token']);
});

it('labels the avatars in the language of the visitor, or else in English', function (string $locale, array $labels) {
    registerBetaAvatar();
    app()->setLocale($locale);

    $options = array_column(app(Avatars::class)->options(User::factory()->betaTester()->create()), 'label', 'value');

    expect($options)->toMatchArray($labels);
})->with([
    'English' => ['en', ['general/die' => 'Die', 'destination-goteborg/herring-gull' => 'Herring gull', 'configurable-game/token' => 'Token']],
    'Swedish' => ['sv', ['general/die' => 'Tärning', 'destination-goteborg/herring-gull' => 'Gråtrut', 'configurable-game/token' => 'Token']],
]);

it('logs and skips a game whose avatars cannot be read, and still offers the others', function () {
    Log::spy();
    app()->instance(ConfigurableGame::class, new class extends ConfigurableGame
    {
        public function avatars(): array
        {
            throw new RuntimeException('The avatars are not ready.');
        }
    });
    config(['games.manifests' => [ConfigurableGame::class, DestinationGoteborg::class]]);

    expect(offeredAvatars(null))->toBe([...GENERAL_AVATARS, ...DESTINATION_AVATARS]);

    Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context) => str_starts_with($message, '[manifest.error] ')
        && $context['exception'] instanceof RuntimeException);
});

it('shows an avatar only while the viewer could pick it', function (?string $avatar, ?string $shown) {
    registerBetaAvatar();

    expect(app(Avatars::class)->shownTo($avatar, User::factory()->create()))->toBe($shown);
})->with([
    'general' => ['general/meeple', 'general/meeple'],
    'of a public game' => ['destination-goteborg/crane', 'destination-goteborg/crane'],
    'of a beta game' => ['configurable-game/token', null],
    'retired' => ['general/retired', null],
    'from before the namespaces' => ['crab', null],
    'none' => [null, null],
]);

it('moves the two kept avatars to their game and empties the ten others', function () {
    foreach (['herring-gull', 'crane', 'harbour-seal', 'crab', 'shrimp', 'cinnamon-bun', 'umbrella', 'lipstick', 'fish-church', 'masthugg-church', 'alvsborg-bridge', 'barque-viking', null] as $avatar) {
        User::factory()->create(['avatar' => $avatar]);
    }

    (require database_path('migrations/2026_12_24_120000_move_avatars_to_namespaced_keys.php'))->up();

    expect(storedAvatars())->toBe([...DESTINATION_AVATARS, ...array_fill(0, 11, null)]);
});

it('gives the two kept avatars their old keys on rollback and empties what the old code cannot read', function () {
    foreach ([...DESTINATION_AVATARS, 'general/meeple', 'another-game/token', null] as $avatar) {
        User::factory()->create(['avatar' => $avatar]);
    }

    (require database_path('migrations/2026_12_24_120000_move_avatars_to_namespaced_keys.php'))->down();

    expect(storedAvatars())->toBe(['herring-gull', 'crane', null, null, null]);
});
