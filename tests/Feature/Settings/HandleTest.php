<?php

use App\Enums\GameStatus;
use App\Models\Game;
use App\Models\ReleasedHandle;
use App\Models\User;

beforeEach(fn () => $this->withoutVite());

test('an account without a handle chooses one before any game, room or settings page', function (string $route) {
    $this->actingAs(User::factory()->withoutHandle()->create())
        ->get(route($route))
        ->assertRedirect(route('handle.create'));
})->with(['destination-goteborg.play.create', 'destination-goteborg.rooms.create', 'profile.edit', 'security.edit', 'appearance.edit']);

test('an account without a handle can still log out', function () {
    $this->actingAs(User::factory()->withoutHandle()->create())->post(route('logout'));

    $this->assertGuest();
});

test('the page to choose a handle offers the avatars', function () {
    $this->actingAs(User::factory()->withoutHandle()->create())
        ->get(route('handle.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('auth/choose-handle')->has('avatars', 14));
});

test('a chosen handle leads on to the page that was asked for', function () {
    $user = User::factory()->withoutHandle()->create();
    $this->actingAs($user)->get(route('destination-goteborg.rooms.create'));

    $this->post(route('handle.store'), ['handle' => 'Åsa', 'avatar' => 'general/pawn'])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('destination-goteborg.rooms.create'));

    expect($user->refresh())
        ->handle->toBe('Åsa')
        ->avatar->toBe('general/pawn')
        ->handle_changed_at->toBeNull();
    $this->get(route('destination-goteborg.rooms.create'))->assertOk();
});

test('the handle chosen first is checked as at registration', function () {
    User::factory()->create(['handle' => 'Åsa']);

    $this->actingAs(User::factory()->withoutHandle()->create())
        ->post(route('handle.store'), ['handle' => 'åsa', 'avatar' => 'pär'])
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.', 'avatar' => 'Choose an avatar.']);
});

test('an avatar that the account may not pick is refused with a first handle', function (string $avatar) {
    registerBetaAvatar();
    $user = User::factory()->withoutHandle()->create();

    $this->actingAs($user)->post(route('handle.store'), ['handle' => 'Berit', 'avatar' => $avatar])
        ->assertSessionHasErrors(['avatar' => 'Choose an avatar.']);

    expect($user->refresh())->handle->toBeNull()->avatar->toBeNull();
})->with([
    'from before the namespaces' => ['crab'],
    'unknown' => ['general/unknown'],
    'of a beta game' => ['configurable-game/token'],
]);

test('the page to choose a handle offers an account with beta access the avatar of a beta game', function () {
    registerBetaAvatar();

    $this->actingAs(User::factory()->withoutHandle()->betaTester()->create())->get(route('handle.create'))
        ->assertInertia(fn ($page) => $page->has('avatars', 15)->where('avatars.14.value', 'configurable-game/token'));
});

test('an account with beta access may pick the avatar of a beta game with its first handle', function () {
    registerBetaAvatar();
    $user = User::factory()->withoutHandle()->betaTester()->create();

    $this->actingAs($user)->post(route('handle.store'), ['handle' => 'Berit', 'avatar' => 'configurable-game/token'])->assertSessionHasNoErrors();

    expect($user->refresh()->avatar)->toBe('configurable-game/token');
});

test('an account with a handle does not choose a first one again', function () {
    $user = User::factory()->create(['handle' => 'Åsa']);

    $this->actingAs($user)->get(route('handle.create'))->assertRedirect(route('profile.edit'));
    $this->post(route('handle.store'), ['handle' => 'Berit', 'avatar' => 'general/die'])->assertRedirect(route('profile.edit'));

    expect($user->refresh()->handle)->toBe('Åsa');
});

test('a changed handle releases the old one for good', function () {
    $this->freezeSecond();
    $user = User::factory()->create(['handle' => 'Gamla']);

    $this->actingAs($user)
        ->patch(route('handle.update'), ['handle' => 'Nya'])
        ->assertSessionHasNoErrors()
        ->assertInertiaFlashMissing('toast')
        ->assertRedirect(route('profile.edit'));

    expect($user->refresh())->handle->toBe('Nya')->handle_key->toBe('nya')->handle_changed_at->toEqual(now())
        ->and(ReleasedHandle::query()->sole())->key->toBe(ReleasedHandle::keyFor('gamla'))->user_id->toBe($user->id);

    $this->actingAs(User::factory()->withoutHandle()->create())
        ->post(route('handle.store'), ['handle' => 'GAMLA', 'avatar' => 'general/die'])
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);
});

test('a handle can change how it is written without being released', function () {
    $user = User::factory()->create(['handle' => 'asa']);

    $this->actingAs($user)->patch(route('handle.update'), ['handle' => 'Asa'])->assertSessionHasNoErrors();

    expect($user->refresh()->handle)->toBe('Asa')
        ->and(ReleasedHandle::query()->count())->toBe(0);
});

test('a handle changes once in 30 days, counted in days', function () {
    $this->travelTo('2026-12-15 23:30');
    $user = User::factory()->create(['handle' => 'Ett']);
    $this->actingAs($user)->patch(route('handle.update'), ['handle' => 'Tva'])->assertSessionHasNoErrors();
    $this->travelTo('2027-01-13 23:59:59');

    $this->patch(route('handle.update'), ['handle' => 'Tre'])
        ->assertSessionHasErrors(['handle' => 'You can change your handle again on 14 January 2027.']);
    $this->get(route('profile.edit'))->assertInertia(fn ($page) => $page->where('handleChangeableOn', '14 January 2027'));

    $this->travelTo('2027-01-14 00:00');
    $this->get(route('profile.edit'))->assertInertia(fn ($page) => $page->where('handleChangeableOn', null));
    $this->patch(route('handle.update'), ['handle' => 'Tre'])->assertSessionHasNoErrors();

    expect($user->refresh()->handle)->toBe('Tre');
});

test('a changed handle is checked as at registration', function (string $handle, string $error) {
    User::factory()->create(['handle' => 'Upptaget']);

    $this->actingAs(User::factory()->create())
        ->patch(route('handle.update'), ['handle' => $handle])
        ->assertSessionHasErrors(['handle' => $error]);
})->with([
    ['uppTAGET', 'That handle is taken. Choose another.'],
    ['admin', 'That handle is taken. Choose another.'],
    ["pa\u{0308}r", 'Use 3 to 20 characters: letters a to z, å, ä, ö, digits or hyphens.'],
    ['you', 'Choose another name.'],
]);

test('a changed handle renames the seats of the account in unfinished games only', function () {
    $user = User::factory()->create(['handle' => 'Gamla']);
    $playing = Game::factory()->create(['status' => GameStatus::Playing]);
    $finished = Game::factory()->create(['status' => GameStatus::Finished]);
    foreach ([$playing, $finished] as $game) {
        $game->seats()->create(['seat' => 0, 'name' => 'Gamla', 'user_id' => $user->id]);
        $game->seats()->create(['seat' => 1, 'name' => 'Anna', 'guest_hash' => 'someone']);
    }

    $this->actingAs($user)->patch(route('handle.update'), ['handle' => 'Nya'])->assertSessionHasNoErrors();

    expect($playing->seats()->pluck('name')->all())->toBe(['Nya', 'Anna'])
        ->and($finished->seats()->pluck('name')->all())->toBe(['Gamla', 'Anna']);
});

test('two people taking one handle at once leave the second with the taken message, not an error', function () {
    $user = User::factory()->create(['handle' => 'Gamla']);
    User::updating(function () {
        User::flushEventListeners();
        User::factory()->create(['handle' => 'Nya']);
    });

    $this->actingAs($user)->patch(route('handle.update'), ['handle' => 'Nya'])
        ->assertSessionHasErrors(['handle' => 'That handle is taken. Choose another.']);

    expect($user->refresh())->handle->toBe('Gamla')->and(ReleasedHandle::query()->count())->toBe(0);
});

test('a handle that would give a seat in a room the name of another seat there is refused', function () {
    $user = User::factory()->create(['handle' => 'Gamla']);
    $room = Game::factory()->create(['status' => GameStatus::Lobby]);
    $room->seats()->create(['seat' => 0, 'name' => 'Gamla', 'user_id' => $user->id]);
    $room->seats()->create(['seat' => 1, 'name' => 'nYa', 'guest_hash' => 'someone']);

    $this->actingAs($user)->patch(route('handle.update'), ['handle' => 'Nya'])
        ->assertSessionHasErrors(['handle' => "Someone in room {$room->code} already has the name Nya."]);

    expect($user->refresh())->handle->toBe('Gamla')
        ->and($room->seats()->pluck('name')->all())->toBe(['Gamla', 'nYa'])
        ->and(ReleasedHandle::query()->count())->toBe(0);
});
