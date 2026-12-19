<?php

use App\Models\Game;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;

beforeEach(function () {
    $this->player = User::factory()->create(['name' => 'Real Name', 'handle' => 'Åsa']);
});

it('seats a player in a game against bots by the account, under the handle', function () {
    $game = $this->actingAs($this->player)->startGame('easy');

    expect($game->seats[0]->only(['user_id', 'name', 'guest_hash']))
        ->toBe(['user_id' => $this->player->id, 'name' => 'Åsa', 'guest_hash' => null]);
});

it('lets a player into their game from any browser, and nobody else', function () {
    $game = $this->actingAs($this->player)->startGame('easy');

    $this->actAsGuest('another browser')->get(route('destination-goteborg.matches.show', $game))->assertOk();
    $this->sendAction($game, $game->version, 0)->assertOk();

    $this->actingAs(User::factory()->create())->get(route('destination-goteborg.matches.show', $game))->assertNotFound();
    $this->app['auth']->forgetGuards();
    $this->get(route('destination-goteborg.matches.show', $game))->assertNotFound();
});

it('keeps the guest games of this browser playable after logging in', function () {
    $game = $this->startGame('easy');

    $this->actingAs($this->player)->get(route('destination-goteborg.matches.show', $game))->assertOk();
    $this->sendAction($game, $game->version, 0)->assertOk();

    expect($game->seats[0]->fresh())->user_id->toBeNull()->guest_hash->toBe($this->guestHash('me'));
});

it('creates and joins rooms as a player under the handle without asking for a name', function () {
    $this->actingAs($this->player)->post(route('destination-goteborg.rooms.store'))->assertSessionHasNoErrors();
    $room = Game::query()->sole();
    $other = User::factory()->create(['handle' => 'Berit']);
    $this->actingAs($other)->actAsGuest('Berit')->post(route('destination-goteborg.rooms.seats.store', $room))->assertSessionHasNoErrors();

    expect($room->seats()->get()->map->only(['name', 'user_id', 'guest_hash', 'is_host'])->all())->toBe([
        ['name' => 'Åsa', 'user_id' => $this->player->id, 'guest_hash' => null, 'is_host' => true],
        ['name' => 'Berit', 'user_id' => $other->id, 'guest_hash' => null, 'is_host' => false],
    ]);
    $this->get(route('destination-goteborg.rooms.show', $room))->assertInertia(fn ($page) => $page->where('status', 'lobby')->where('room.seats.1.isYou', true));
});

it('never gives an account two seats in one game', function () {
    $room = $this->createRoom(['Anna']);

    $this->actingAs($this->player)->actAsGuest('one browser')->post(route('destination-goteborg.rooms.seats.store', $room))->assertSessionHasNoErrors();
    $this->actAsGuest('another browser')->post(route('destination-goteborg.rooms.seats.store', $room))->assertSessionHasNoErrors()->assertRedirect();

    expect($room->seats()->where('user_id', $this->player->id)->count())->toBe(1)
        ->and($room->seats()->count())->toBe(2);
});

it('refuses a second seat for one account in the database', function () {
    $game = Game::factory()->create();
    $game->seats()->create(['seat' => 0, 'name' => 'Åsa', 'user_id' => $this->player->id]);

    $game->seats()->create(['seat' => 1, 'name' => 'Åsa', 'user_id' => $this->player->id]);
})->throws(UniqueConstraintViolationException::class);

it('refuses a player whose handle someone in the room already has as a name', function () {
    $room = $this->createRoom(['åsa']);

    $this->actingAs($this->player)->actAsGuest('Åsa')->post(route('destination-goteborg.rooms.seats.store', $room))
        ->assertSessionHasErrors(['name' => 'Someone in this room already has the name Åsa.']);
});

it('lets a player leave a room and remove the others as host', function () {
    $this->actingAs($this->player)->actAsGuest('one browser')->post(route('destination-goteborg.rooms.store'));
    $room = Game::query()->sole();
    $this->app['auth']->forgetGuards();
    $this->joinRoom($room, 'Bo');

    $this->actingAs($this->player)->actAsGuest('another browser')
        ->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats()->where('name', 'Bo')->value('id')]))
        ->assertRedirect(route('destination-goteborg.rooms.show', $room));
    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats()->value('id')]))
        ->assertRedirect(route('destination-goteborg.rooms.create'));

    $this->assertDatabaseEmpty('game_seats');
});

it('tells the browser that a seat of an account is one', function () {
    $game = $this->actingAs($this->player)->startGame('easy');

    $this->get(route('destination-goteborg.matches.show', $game))->assertOk()->assertInertia(fn ($page) => $page->where('game.isAccountSeat', true));
});

it('tells the browser that a guest seat is not an account seat', function () {
    $game = $this->startGame('easy');

    $this->get(route('destination-goteborg.matches.show', $game))->assertOk()->assertInertia(fn ($page) => $page->where('game.isAccountSeat', false));
});
