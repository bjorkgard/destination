<?php

use App\Enums\Role;
use App\Models\ReleasedHandle;
use App\Models\User;
use Illuminate\Support\Facades\File;
use Laravel\Fortify\Features;

beforeEach(function () {
    $this->skipUnlessFortifyHas(Features::registration());
});

/**
 * @return array<string, string>
 */
function registration(array $overrides = []): array
{
    return [
        'name' => 'Test User',
        'email' => 'test@example.com',
        'password' => 'password',
        'password_confirmation' => 'password',
        'handle' => 'Pär-1',
        'avatar' => 'general/meeple',
        ...$overrides,
    ];
}

test('registration screen can be rendered', function () {
    $response = $this->get(route('register'));

    $response->assertOk()
        ->assertInertia(fn ($page) => $page->has('avatars', 14)->where('avatars.0', ['value' => 'general/meeple', 'label' => 'Meeple']));
});

test('registration says that creating an account accepts the terms and the privacy notice, and links to both', function () {
    // No test here renders React, so this reads the page: the line and both links sit together under the button.
    $page = File::get(resource_path('js/pages/auth/register.tsx'));

    expect($page)->toMatch("#'By creating an account, you accept the terms and the privacy notice\\.',\\s*\\)\\}\\{' '\\}\\s*<TextLink href=\\{terms\\(\\)\\}[^>]*>\\s*\\{t\\('Terms'\\)\\}\\s*</TextLink>\\s*\\{' · '\\}\\s*<TextLink href=\\{privacy\\(\\)\\}#")
        ->and(route('legal.terms', absolute: false))->toBe('/terms')
        ->and(route('legal.privacy', absolute: false))->toBe('/privacy');
});

test('new users can register', function () {
    $response = $this->post(route('register.store'), registration());

    $this->assertAuthenticated();
    $response->assertRedirect(route('lobby', absolute: false));
    expect(User::query()->sole())
        ->handle->toBe('Pär-1')
        ->handle_key->toBe('pär-1')
        ->avatar->toBe('general/meeple')
        ->handle_changed_at->toBeNull();
});

test('a role sent with the registration is ignored', function () {
    $this->post(route('register.store'), registration(['role' => 'admin']))->assertSessionHasNoErrors();

    expect(User::query()->sole()->role)->toBe(Role::Player);
});

test('beta access sent with the registration is ignored', function () {
    $this->post(route('register.store'), registration(['has_beta_access' => true]))->assertSessionHasNoErrors();

    expect(User::query()->sole()->has_beta_access)->toBeFalse();
});

test('a handle has 3 to 20 of a-z, å, ä, ö, digits and hyphens in either case', function (string $handle) {
    $this->post(route('register.store'), registration(['handle' => $handle]))->assertSessionHasNoErrors();

    expect(User::query()->sole()->handle)->toBe($handle);
})->with([
    'pär' => 'pär',
    'Åsa' => 'Åsa',
    'capitals' => 'ÄLVA-ÖÅ',
    'digits' => '007',
    '20 characters' => str_repeat('ö', 20),
]);

test('a handle with anything else is refused', function (string $handle) {
    $this->post(route('register.store'), registration(['handle' => $handle]))
        ->assertSessionHasErrors(['handle' => 'Use 3 to 20 characters: letters a to z, å, ä, ö, digits or hyphens.']);

    $this->assertGuest();
})->with([
    'too short' => 'pä',
    'too long' => str_repeat('a', 21),
    'empty' => '',
    'ä as a with a combining mark' => "pa\u{0308}r",
    'Å as A with a combining ring' => "A\u{030A}sa",
    'other Latin letter' => 'jørgen',
    'accent' => 'josé',
    'space' => 'anna b',
    'underscore' => 'anna_b',
    'Cyrillic look-alike' => "\u{0430}nna",
    'full-width' => 'ａｎｎａ',
]);

test('a handle must be free regardless of case', function () {
    User::factory()->create(['handle' => 'Pär']);

    $this->post(route('register.store'), registration(['handle' => 'pÄR']))
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);

    $this->assertGuest();
});

test('a handle that differs only by å, ä or ö is free', function () {
    User::factory()->create(['handle' => 'par']);

    $this->post(route('register.store'), registration(['handle' => 'pär']))->assertSessionHasNoErrors();

    $this->assertAuthenticated();
});

test('a released handle is never free again', function () {
    ReleasedHandle::query()->create(['key' => ReleasedHandle::keyFor('Gamla-Pär')]);

    $this->post(route('register.store'), registration(['handle' => 'gamla-pär']))
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);
});

test('a reserved handle is refused, also with hyphens', function (string $handle) {
    $this->post(route('register.store'), registration(['handle' => $handle]))
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);
})->with(['Admin', 'ad-min', 'support', 'moderator', 'bot', 'guest', 'gast', 'spelare', 'spel', 'rum', 'losenord', 'settings', 'profil', 'dashboard', 'profile']);

test('a handle goes through the display name filter', function (string $handle) {
    $this->post(route('register.store'), registration(['handle' => $handle]))
        ->assertSessionHasErrors(['handle' => 'Choose another name.']);
})->with(['you', 'Y-o-u', 'fuck-off']);

test('an avatar from the set is required', function (?string $avatar) {
    $this->post(route('register.store'), registration(['avatar' => $avatar]))
        ->assertSessionHasErrors(['avatar' => 'Choose an avatar.']);
})->with(['missing' => null, 'unknown' => 'avatar-1', 'from before the namespaces' => 'crab']);

test('a guest is neither offered nor allowed the avatar of a beta game', function () {
    registerBetaAvatar();

    $this->get(route('register'))->assertInertia(fn ($page) => $page->has('avatars', 14));
    $this->post(route('register.store'), registration(['avatar' => 'configurable-game/token']))
        ->assertSessionHasErrors(['avatar' => 'Choose an avatar.']);
});

test('two people registering one handle at once get the taken message for the second, not an error', function () {
    User::creating(function () {
        User::flushEventListeners();
        User::factory()->create(['handle' => 'Pär-1', 'email' => 'first@example.com']);
    });

    $this->post(route('register.store'), registration())
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);

    $this->assertGuest();
});

test('one network can create 5 accounts an hour, not counting refused ones', function () {
    $this->freezeTime();

    foreach (range(1, 5) as $number) {
        $this->post(route('register.store'), registration(['email' => "person{$number}@example.com", 'handle' => 'x']))
            ->assertSessionHasErrors('handle');
        $this->post(route('register.store'), registration(['email' => "person{$number}@example.com", 'handle' => "Person-{$number}"]))
            ->assertSessionHasNoErrors();
        $this->post(route('logout'));
    }

    $this->post(route('register.store'), registration(['email' => 'person6@example.com', 'handle' => 'Person-6']))
        ->assertTooManyRequests();
    $this->assertDatabaseCount('users', 5);
    $this->travel(61)->minutes();
    $this->post(route('register.store'), registration(['email' => 'person6@example.com', 'handle' => 'Person-6']))
        ->assertSessionHasNoErrors();
});

test('accounts created through JSON count against the 5 an hour too', function () {
    $this->freezeTime();

    foreach (range(1, 5) as $number) {
        $this->postJson(route('register.store'), registration(['email' => "person{$number}@example.com", 'handle' => "Person-{$number}"]))
            ->assertCreated();
        $this->postJson(route('logout'));
    }

    $this->postJson(route('register.store'), registration(['email' => 'person6@example.com', 'handle' => 'Person-6']))
        ->assertTooManyRequests();
    $this->assertDatabaseCount('users', 5);
});
