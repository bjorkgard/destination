<?php

use App\Enums\Role;
use App\Models\User;

it('makes only the given account an admin', function () {
    $user = User::factory()->create(['email' => 'anna@example.com', 'handle' => 'Anna']);
    $other = User::factory()->create();

    $this->artisan('users:make-admin', ['email' => 'anna@example.com'])
        ->expectsOutputToContain('anna@example.com (Anna) is now an admin.')
        ->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Admin)
        ->and($other->refresh()->role)->toBe(Role::Player);
});

it('refuses an email that no account has', function () {
    $user = User::factory()->create();

    $this->artisan('users:make-admin', ['email' => 'nobody@example.com'])
        ->expectsOutputToContain('No account has the email nobody@example.com.')
        ->assertExitCode(1);

    expect($user->refresh()->role)->toBe(Role::Player);
});

it('finds the account regardless of the case of the given email', function () {
    $user = User::factory()->create(['email' => 'anna@example.com']);

    $this->artisan('users:make-admin', ['email' => 'Anna@Example.COM'])->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Admin);
});

it('does not take a look-alike email for the account', function (array $options, Role $role) {
    // Only MySQL, which CI also runs, treats these two emails as one. SQLite tells them apart by itself.
    $user = User::factory()->create(['email' => 'par@example.com']);
    $user->forceFill(['role' => $role])->save();

    $this->artisan('users:make-admin', ['email' => 'pär@example.com', ...$options])
        ->expectsOutputToContain('No account has the email pär@example.com.')
        ->assertExitCode(1);

    expect($user->refresh()->role)->toBe($role);
})->with([
    'appoint' => [[], Role::Player],
    'revoke' => [['--revoke' => true], Role::Admin],
]);

it('refuses an unverified account and leaves its role', function (Role $role) {
    $user = User::factory()->unverified()->create(['email' => 'anna@example.com', 'handle' => 'Anna']);
    $user->forceFill(['role' => $role])->save();

    $this->artisan('users:make-admin', ['email' => 'anna@example.com'])
        ->expectsOutputToContain('anna@example.com (Anna) has not verified the email. Verify it first, then run this again.')
        ->assertExitCode(1);

    expect($user->refresh()->role)->toBe($role);
})->with(['player' => Role::Player, 'already admin' => Role::Admin]);

it('says so when the account is already an admin', function () {
    $user = User::factory()->admin()->create(['email' => 'anna@example.com', 'handle' => 'Anna']);

    $this->artisan('users:make-admin', ['email' => 'anna@example.com'])
        ->expectsOutputToContain('anna@example.com (Anna) is already an admin.')
        ->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Admin);
});

it('shows an account without a handle as such', function () {
    User::factory()->withoutHandle()->create(['email' => 'anna@example.com']);

    $this->artisan('users:make-admin', ['email' => 'anna@example.com'])
        ->expectsOutputToContain('anna@example.com (no handle yet) is now an admin.')
        ->assertExitCode(0);
});

it('prints an email with console tags as it was typed', function () {
    $email = '<fg=nope>@example.com';
    $user = User::factory()->create(['email' => $email, 'handle' => 'Anna']);

    $this->artisan('users:make-admin', ['email' => $email])
        ->expectsOutputToContain("{$email} (Anna) is now an admin.")
        ->assertExitCode(0);
    $this->artisan('users:make-admin', ['email' => "x{$email}"])
        ->expectsOutputToContain("No account has the email x{$email}.")
        ->assertExitCode(1);

    expect($user->refresh()->role)->toBe(Role::Admin);
});

it('revokes only the given admin and lists the remaining ones', function () {
    $user = User::factory()->admin()->create(['email' => 'anna@example.com', 'handle' => 'Anna']);
    $other = User::factory()->admin()->create(['email' => 'bo@example.com', 'handle' => 'Bo-1']);
    $withoutHandle = User::factory()->admin()->withoutHandle()->create(['email' => 'cleo@example.com']);
    User::factory()->create(['email' => 'player@example.com']);

    $this->artisan('users:make-admin', ['email' => 'anna@example.com', '--revoke' => true])
        ->expectsOutputToContain('anna@example.com (Anna) is now a player.')
        ->expectsOutputToContain('Remaining admins:')
        ->expectsOutputToContain('bo@example.com (Bo-1)')
        ->expectsOutputToContain('cleo@example.com (no handle yet)')
        ->doesntExpectOutputToContain('player@example.com')
        ->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Player)
        ->and($other->refresh()->role)->toBe(Role::Admin)
        ->and($withoutHandle->refresh()->role)->toBe(Role::Admin);
});

it('revokes an unverified admin, also when it is the last one', function () {
    $user = User::factory()->admin()->unverified()->create();

    $this->artisan('users:make-admin', ['email' => $user->email, '--revoke' => true])
        ->expectsOutputToContain('There are no admins.')
        ->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Player);
});

it('says so when the account to revoke is already a player, and lists the admins', function () {
    $user = User::factory()->create(['email' => 'anna@example.com', 'handle' => 'Anna']);
    User::factory()->admin()->create(['email' => 'bo@example.com', 'handle' => 'Bo-1']);

    $this->artisan('users:make-admin', ['email' => 'anna@example.com', '--revoke' => true])
        ->expectsOutputToContain('anna@example.com (Anna) is already a player.')
        ->expectsOutputToContain('bo@example.com (Bo-1)')
        ->assertExitCode(0);

    expect($user->refresh()->role)->toBe(Role::Player);
});

it('lists an admin who changed email when the old, now unregistered address is revoked', function () {
    $admin = User::factory()->admin()->create(['email' => 'old@example.com', 'handle' => 'Anna']);
    $admin->update(['email' => 'new@example.com']);

    $this->artisan('users:make-admin', ['email' => 'old@example.com', '--revoke' => true])
        ->expectsOutputToContain('No account has the email old@example.com.')
        ->expectsOutputToContain('new@example.com (Anna)')
        ->assertExitCode(1);

    expect($admin->refresh()->role)->toBe(Role::Admin);
});

it('revokes the admin who has the address now and lists the one who had it before', function () {
    $before = User::factory()->admin()->create(['email' => 'old@example.com', 'handle' => 'Anna']);
    $before->update(['email' => 'new@example.com']);
    $now = User::factory()->admin()->create(['email' => 'old@example.com', 'handle' => 'Bo-1']);

    $this->artisan('users:make-admin', ['email' => 'old@example.com', '--revoke' => true])
        ->expectsOutputToContain('old@example.com (Bo-1) is now a player.')
        ->expectsOutputToContain('new@example.com (Anna)')
        ->assertExitCode(0);

    expect($now->refresh()->role)->toBe(Role::Player)
        ->and($before->refresh()->role)->toBe(Role::Admin);
});
