<?php

use App\Games\GameRegistry;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Tests\Fixtures\Games\CounterGame;

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin);
});

it('sets beta access to the value sent, also when it is sent again', function (bool $before, bool $wanted) {
    $user = User::factory()->create();
    $user->forceFill(['has_beta_access' => $before])->save();
    $others = [User::factory()->create(), User::factory()->betaTester()->create()];

    foreach ([1, 2] as $time) {
        $this->patchJson(route('admin.users.beta-access.update', $user), ['has_beta_access' => $wanted])->assertNoContent();

        expect($user->refresh()->has_beta_access)->toBe($wanted);
    }

    expect($others[0]->refresh()->has_beta_access)->toBeFalse()
        ->and($others[1]->refresh()->has_beta_access)->toBeTrue()
        ->and($this->admin->refresh()->has_beta_access)->toBeFalse();
})->with([
    'grant' => [false, true],
    'grant what is there' => [true, true],
    'revoke' => [true, false],
    'revoke what is not there' => [false, false],
]);

it('refuses a value that is not a boolean', function (array $data) {
    $user = User::factory()->betaTester()->create();

    $this->patchJson(route('admin.users.beta-access.update', $user), $data)->assertJsonValidationErrors('has_beta_access');

    expect($user->refresh()->has_beta_access)->toBeTrue();
})->with([
    'missing' => [[]],
    'null' => [['has_beta_access' => null]],
    'a word' => [['has_beta_access' => 'no']],
]);

it('answers a player with 403, whether or not the user exists', function () {
    $user = User::factory()->create();
    $this->actingAs(User::factory()->create());

    $this->patchJson(route('admin.users.beta-access.update', $user), ['has_beta_access' => true])->assertForbidden();
    $this->patchJson(route('admin.users.beta-access.update', 999999), ['has_beta_access' => true])->assertForbidden();

    expect($user->refresh()->has_beta_access)->toBeFalse();
});

it('has no address for an ID with letters, so a player gets 404 before the admin check', function () {
    $this->actingAs(User::factory()->create())
        ->patchJson(route('admin.users.beta-access.update', 'abc'), ['has_beta_access' => true])
        ->assertNotFound();
});

it('sends a guest to the login', function () {
    $user = User::factory()->create();
    auth()->logout();

    $this->patch(route('admin.users.beta-access.update', $user), ['has_beta_access' => true])->assertRedirect(route('login'));

    expect($user->refresh()->has_beta_access)->toBeFalse();
});

it('answers an admin with 404 for a user who does not exist', function (string $id) {
    Log::spy();

    $this->patchJson(route('admin.users.beta-access.update', $id), ['has_beta_access' => true])->assertNotFound();

    Log::shouldNotHaveReceived('info');
})->with([
    'an unknown id' => ['999999'],
    'an id larger than any integer' => ['99999999999999999999999'],
]);

it('logs who changed whose access to what, once, without a name or an email', function (bool $wanted) {
    $user = User::factory()->create();
    $user->forceFill(['has_beta_access' => ! $wanted])->save();
    Log::spy();

    $this->patchJson(route('admin.users.beta-access.update', $user), ['has_beta_access' => $wanted])->assertNoContent();
    $this->patchJson(route('admin.users.beta-access.update', $user), ['has_beta_access' => $wanted])->assertNoContent();

    Log::shouldHaveReceived('info')->once()->with('Beta access changed.', [
        'admin_id' => $this->admin->id,
        'user_id' => $user->id,
        'has_beta_access' => $wanted,
    ]);
})->with(['grant' => [true], 'revoke' => [false]]);

it('logs nothing when someone else changed it first', function () {
    // The admin's list still shows no access.
    $user = User::factory()->betaTester()->create();
    Log::spy();

    $this->patchJson(route('admin.users.beta-access.update', $user), ['has_beta_access' => true])->assertNoContent();

    Log::shouldNotHaveReceived('info');
});

it('shows a beta game to an admin who gave themselves access', function () {
    $registered = config('games.manifests');
    config(['games.manifests' => [CounterGame::class]]);
    Route::middleware('web')->group(fn () => app(GameRegistry::class)->registerRoutes());
    Route::getRoutes()->refreshNameLookups();
    config(['games.manifests' => [...$registered, CounterGame::class]]);
    $this->get('/games/counter-game/play')->assertNotFound();

    $this->patchJson(route('admin.users.beta-access.update', $this->admin), ['has_beta_access' => true])->assertNoContent();
    // The next request reads the account again, as it does outside a test.
    $this->actingAs($this->admin->fresh());

    $this->get('/games/counter-game/play')->assertOk();
});
