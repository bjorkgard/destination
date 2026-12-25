<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\BoardGame;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\SharedFlight;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

// The real manifest, not the public one that TestCase binds for the rest of the suite.
beforeEach(fn () => app()->bind(DestinationGoteborg::class, DestinationGoteborg::class));

it('is a beta game', function () {
    expect(app(DestinationGoteborg::class)->isBeta())->toBeTrue();
});

it('answers a guest and a user without beta access with 404', function () {
    $this->get(route('destination-goteborg.show'))->assertNotFound();
    $this->actingAs(User::factory()->create())->get(route('destination-goteborg.show'))->assertNotFound();
});

it('shows the front page to a user with beta access', function () {
    $this->actingAs(User::factory()->betaTester()->create())->get(route('destination-goteborg.show'))->assertOk();
});

it('answers the shared flight, room and match of a seat with 404 without beta access', function (bool $signedIn, string $page) {
    $user = User::factory()->create();
    $seat = $signedIn ? ['user_id' => $user->id] : ['guest_hash' => $this->guestHash('me')];
    $room = Game::factory()->create(['status' => GameStatus::Lobby, 'code' => 'ABCDEF']);
    $match = Game::factory()->create(['status' => GameStatus::Finished]);
    GameSeat::factory()->for($room)->create($seat);
    $played = GameSeat::factory()->for($match)->create($seat);
    // Only an account can share a flight, so a guest opens the link of someone else.
    $shared = $signedIn ? $played : GameSeat::factory()->for($match)->create(['seat' => 1, 'user_id' => $user->id]);
    $shared->update(['score' => 42, 'longest_route' => 2, 'finished_at' => now()]);
    $match->events()->create([
        'sequence' => 1,
        'version' => 1,
        'type' => 'route_claimed',
        'public' => ['seat' => $shared->seat, 'routeId' => 'stenpiren-jarntorget', 'type' => null, 'taxis' => 0, 'points' => 1],
        'private' => [],
    ]);
    $address = match ($page) {
        'flight' => route('destination-goteborg.flights.show', SharedFlight::factory()->create(['game_seat_id' => $shared->id])),
        'room' => route('destination-goteborg.rooms.show', $room),
        'match' => route('destination-goteborg.matches.show', $match),
    };

    if ($signedIn) {
        $this->actingAs($user);
    }

    $this->get($address)->assertNotFound();
})->with(['a guest' => false, 'a signed-in user without access' => true])
    ->with(['flight', 'room', 'match']);

it('is not listed without beta access', function (bool $signedIn, string $route) {
    $this->artisan('games:sync')->assertSuccessful();
    expect(BoardGame::query()->where('key', 'destination-goteborg')->exists())->toBeTrue();

    if ($signedIn) {
        $this->actingAs(User::factory()->create());
    }

    $this->get(route($route))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('games', []));
})->with(['a guest' => false, 'a signed-in user without access' => true])
    ->with(['the start page' => 'home', 'the lobby' => 'lobby']);
