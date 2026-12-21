<?php

use App\Enums\Role;
use App\Models\User;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;

/**
 * Add a page that only the admin middleware group guards.
 */
function adminPage(): string
{
    Route::middleware(['web', 'admin'])->get('admin-only', fn () => 'ok');

    return 'admin-only';
}

it('lets only an admin through the gate', function () {
    expect(Gate::forUser(User::factory()->admin()->create())->allows('admin'))->toBeTrue()
        ->and(Gate::forUser(User::factory()->create())->allows('admin'))->toBeFalse()
        ->and(Gate::forUser(null)->allows('admin'))->toBeFalse();
});

it('shows an admin page to an admin', function () {
    $this->actingAs(User::factory()->admin()->create())->get(adminPage())->assertOk();
});

it('answers a player on an admin page with 403', function () {
    $this->actingAs(User::factory()->create())->get(adminPage())->assertForbidden();
});

it('sends a guest on an admin page to the login', function () {
    $this->get(adminPage())->assertRedirect(route('login'));
});

it('sends an unverified admin to the email verification', function () {
    $this->actingAs(User::factory()->admin()->unverified()->create())->get(adminPage())->assertRedirect(route('verification.notice'));
});

it('sends an admin without a handle to choose one', function () {
    $this->actingAs(User::factory()->admin()->withoutHandle()->create())->get(adminPage())->assertRedirect(route('handle.create'));
});

it('answers a revoked admin with 403 on the next request of the same session', function () {
    $admin = User::factory()->admin()->create();
    $page = adminPage();
    $this->post(route('login.store'), ['email' => $admin->email, 'password' => 'password']);
    $this->get($page)->assertOk();

    $this->artisan('users:make-admin', ['email' => $admin->email, '--revoke' => true])->assertSuccessful();
    // The next request reads the account again, as it does outside a test.
    $this->app['auth']->forgetGuards();

    $this->get($page)->assertForbidden();
    $this->assertAuthenticatedAs($admin);
});

it('shares the role of the signed-in user with every page', function (Role $role, string $shared) {
    $user = User::factory()->create();
    $user->forceFill(['role' => $role])->save();

    $this->actingAs($user)->get(route('profile.edit'))
        ->assertInertia(fn ($page) => $page->where('auth.user.role', $shared));
})->with([
    'admin' => [Role::Admin, 'admin'],
    'player' => [Role::Player, 'player'],
]);

it('makes a new account a player before it is read back from the database', function () {
    expect(User::factory()->create()->role)->toBe(Role::Player);
});

it('does not let a role be mass assigned', function () {
    expect((new User)->isFillable('role'))->toBeFalse();
});
