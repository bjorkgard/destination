<?php

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Fortify\Features;

test('security page is displayed', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);
    Features::passkeys([
        'confirmPassword' => true,
    ]);

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('security.edit'))
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/security')
            ->where('canManagePasskeys', true)
            ->where('passkeys', [])
            ->where('canManageTwoFactor', true)
            ->where('twoFactorEnabled', false),
        );
});

test('security page requires password confirmation when enabled', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    $user = User::factory()->create();

    Features::twoFactorAuthentication([
        'confirm' => true,
        'confirmPassword' => true,
    ]);

    $response = $this->actingAs($user)
        ->get(route('security.edit'));

    $response->assertRedirect(route('password.confirm'));
});

test('security page renders without two factor when feature is disabled', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    config(['fortify.features' => []]);

    $user = User::factory()->create();

    $this->actingAs($user)
        ->withSession(['auth.password_confirmed_at' => time()])
        ->get(route('security.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('settings/security')
            ->where('canManagePasskeys', false)
            ->where('passkeys', [])
            ->where('canManageTwoFactor', false)
            ->missing('twoFactorEnabled')
            ->missing('hasUnfinishedTwoFactorSetup')
            ->missing('requiresConfirmation'),
        );
});

/**
 * Loads the security page as if the load before it was some time ago, since Fortify cancels nothing within the same second.
 *
 * @param  array{twoFactorEnabled: bool, hasUnfinishedTwoFactorSetup: bool}  $expected
 */
function expectTwoFactorOnSecurityPage(array $expected): void
{
    if (session()->has('two_factor_confirming_at')) {
        session()->put('two_factor_confirming_at', time() - 60);
    }

    test()->get(route('security.edit'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->whereAll($expected));
}

test('security page tells whether a two factor setup is unfinished', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    $user = User::factory()->create();
    $off = ['twoFactorEnabled' => false, 'hasUnfinishedTwoFactorSetup' => false];
    $unfinished = ['twoFactorEnabled' => false, 'hasUnfinishedTwoFactorSetup' => true];

    $this->actingAs($user)->withSession(['auth.password_confirmed_at' => time()]);
    expectTwoFactorOnSecurityPage($off);

    $this->post(route('two-factor.enable'))->assertSessionHasNoErrors();
    expectTwoFactorOnSecurityPage($unfinished);

    $secret = $user->refresh()->two_factor_secret;
    $this->from(route('security.edit'))
        ->post(route('two-factor.confirm'), ['code' => '000'])
        ->assertRedirect(route('security.edit'))
        ->assertSessionHasErrorsIn('confirmTwoFactorAuthentication', 'code');
    expectTwoFactorOnSecurityPage($unfinished);
    expect($user->refresh()->two_factor_secret)->toBe($secret);

    // Any later load without a code cancels it.
    expectTwoFactorOnSecurityPage($off);
    expect($user->refresh()->two_factor_secret)->toBeNull();
});

test('security page has no unfinished setup when two factor is on', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());

    $this->actingAs(User::factory()->withTwoFactor()->create())
        ->withSession(['auth.password_confirmed_at' => time()]);

    expectTwoFactorOnSecurityPage(['twoFactorEnabled' => true, 'hasUnfinishedTwoFactorSetup' => false]);
});

test('password can be updated', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('security.edit'))
        ->put(route('user-password.update'), [
            'current_password' => 'password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ]);

    $response
        ->assertSessionHasNoErrors()
        ->assertInertiaFlashMissing('toast')
        ->assertRedirect(route('security.edit'));

    expect(Hash::check('new-password', $user->refresh()->password))->toBeTrue();
});

test('correct password must be provided to update password', function () {
    $user = User::factory()->create();

    $response = $this
        ->actingAs($user)
        ->from(route('security.edit'))
        ->put(route('user-password.update'), [
            'current_password' => 'wrong-password',
            'password' => 'new-password',
            'password_confirmation' => 'new-password',
        ]);

    $response
        ->assertSessionHasErrors('current_password')
        ->assertRedirect(route('security.edit'));
});
