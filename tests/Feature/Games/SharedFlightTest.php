<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Game\Map\GameMap;
use App\Game\Scoring\LongestRoute;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\SharedFlight;
use App\Models\User;

beforeEach(function () {
    $this->player = User::factory()->create(['name' => 'Real Name', 'handle' => 'Åsa']);
});

/**
 * A game against a bot that the player, or else the guest "me", finished. The seat claimed the routes given, in that order,
 * and the bot claimed one of its own.
 *
 * @param  list<string>  $routeIds
 */
function finishedFlight(?User $user, array $routeIds = ['stenpiren-jarntorget', 'jarntorget-vasaplatsen'], GameStatus $status = GameStatus::Finished): GameSeat
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => $status, 'code' => fake()->unique()->bothify('FLYG##')]);
    $map = app(GameMap::class);
    $claims = [...array_map(fn (string $id) => [0, $id], $routeIds), [1, 'lindholmen-stenpiren']];

    foreach ($claims as $index => [$seat, $routeId]) {
        $game->events()->create([
            'sequence' => $index + 1,
            'version' => $index + 1,
            'type' => 'route_claimed',
            'public' => ['seat' => $seat, 'routeId' => $routeId, 'type' => $map->route($routeId)->type?->value, 'taxis' => 0, 'points' => 1],
            'private' => [],
        ]);
    }

    $game->seats[1]->update(['name' => 'Opponent Olle']);
    $game->seats[0]->update([
        ...($user === null ? ['guest_hash' => test()->guestHash('me'), 'name' => 'Gäst'] : ['user_id' => $user->id, 'name' => $user->handle]),
        'score' => 42,
        'placement' => 1,
        'longest_route' => LongestRoute::for(array_map($map->route(...), $routeIds))->length,
        'finished_at' => $status === GameStatus::Finished ? now() : null,
    ]);

    return $game->seats[0]->fresh();
}

describe('sharing', function () {
    it('gives a registered seat one link of 22 base62 characters, and the same link again', function () {
        $seat = finishedFlight($this->player);

        $token = $this->actingAs($this->player)->postJson(route('games.flight.store', $seat->game_id))->assertOk()->json('token');
        $again = $this->postJson(route('games.flight.store', $seat->game_id))->assertOk()->json('token');

        expect($token)->toMatch('/^[A-Za-z0-9]{22}$/')
            ->and($again)->toBe($token)
            ->and(SharedFlight::query()->sole())->game_seat_id->toBe($seat->id);
    });

    it('refuses a guest seat, which can only watch', function () {
        $seat = finishedFlight(null);

        $this->postJson(route('games.flight.store', $seat->game_id))->assertForbidden();

        expect(SharedFlight::query()->exists())->toBeFalse();
    });

    it('does not let another player share a game they did not sit in', function () {
        $seat = finishedFlight($this->player);

        $this->actingAs(User::factory()->create())->postJson(route('games.flight.store', $seat->game_id))->assertNotFound();

        expect(SharedFlight::query()->exists())->toBeFalse();
    });

    it('refuses a game that is not finished, and a longest route of 0 cars', function () {
        $playing = finishedFlight($this->player, status: GameStatus::Playing);
        $empty = finishedFlight($this->player, []);

        $this->actingAs($this->player)->postJson(route('games.flight.store', $playing->game_id))->assertForbidden();
        $this->postJson(route('games.flight.store', $empty->game_id))->assertForbidden();

        expect(SharedFlight::query()->exists())->toBeFalse();
    });

    it('sends a guest to register and then back to the game', function () {
        $seat = finishedFlight(null);

        $this->get(route('games.flight.register', $seat->game_id))->assertRedirect(route('register'));

        expect(session('url.intended'))->toBe(route('games.show', $seat->game_id));
    });
});

describe('the flight', function () {
    it('flies the longest route the engine picks from the event log, in its order, also when routes tie', function () {
        // Three routes of 2 cars meet at Järntorget: any two of them make a longest route of 4.
        $routeIds = ['jarntorget-vasaplatsen', 'jarntorget-linneplatsen-a', 'jarntorget-brunnsparken-a'];
        $seat = finishedFlight($this->player, $routeIds);
        $engine = LongestRoute::for(array_map(app(GameMap::class)->route(...), $routeIds));
        $token = $this->actingAs($this->player)->postJson(route('games.flight.store', $seat->game_id))->json('token');

        $this->get(route('flights.show', $token))->assertInertia(fn ($page) => $page
            ->component('flights/show')
            ->where('flight.length', 4)
            ->where('flight.mapVersion', app(GameMap::class)->version)
            ->where('flight.routes', array_map(fn (string $id) => [
                'id' => $id,
                'from' => app(GameMap::class)->route($id)->from,
                'to' => app(GameMap::class)->route($id)->to,
                'type' => app(GameMap::class)->route($id)->type?->value,
            ], $engine->routeIds)));

        expect($engine->routeIds)->toHaveCount(2);
    });

    it('follows the engine in a played game: the results carry the seat\'s flight and no link yet', function () {
        $game = $this->actingAs($this->player)->startGame('easy');
        $response = $this->playToTheEnd($game);
        $seat = $response->json('view.seat');

        expect(array_column($response->json('flight.routes') ?? [], 'id'))->toBe($response->json("results.{$seat}.longestRoute.routeIds"))
            ->and($response->json('flightToken'))->toBeNull();
    });
});

describe('the shared page', function () {
    it('plays for a visitor who is logged out, and shows only the owner\'s handle, score, route and date', function () {
        $seat = finishedFlight($this->player);
        $flight = SharedFlight::query()->create(['game_seat_id' => $seat->id]);
        $this->app['auth']->forgetGuards();

        $response = $this->get(route('flights.show', $flight->token))->assertOk()->assertInertia(fn ($page) => $page
            ->component('flights/show')
            ->where('player', ['handle' => 'Åsa', 'avatar' => $this->player->avatar?->value])
            ->where('score', 42)
            ->where('flight.length', 3)
            ->where('date', $seat->finished_at->translatedFormat('j F Y'))
            ->where('isOwner', false)
            ->where('isPublic', false)
            ->etc());

        expect($response->getContent())->not->toContain('Opponent Olle')->not->toContain('FLYG')->not->toContain('Real Name')
            ->and($response->viewData('og'))->toBe(['title' => 'Åsa flew 3 cars through Göteborg', 'image' => url('/city/dusk-wide.webp')]);
    });

    it('links the profile only when it is public', function () {
        $this->player->forceFill(['profile_is_public' => true])->save();
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->get(route('flights.show', $flight->token))->assertInertia(fn ($page) => $page
            ->where('isPublic', true));
    });

    it('answers an unknown token with 404', function () {
        $this->get(route('flights.show', str_repeat('a', 22)))->assertNotFound();
    });

    it('is behind the site password like the rest', function () {
        config(['site.password' => 'secret']);
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->get(route('flights.show', $flight->token))->assertRedirect(route('site-password.show'));
    });
});

describe('deleting', function () {
    it('lets the owner delete the link from its page, which then answers 404', function () {
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->actingAs($this->player)->get(route('flights.show', $flight->token))->assertInertia(fn ($page) => $page->where('isOwner', true));
        $this->delete(route('flights.destroy', $flight->token))->assertRedirect(route('dashboard'));

        $this->get(route('flights.show', $flight->token))->assertNotFound();
    });

    it('answers the results screen without leaving it', function () {
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->actingAs($this->player)->deleteJson(route('flights.destroy', $flight->token))->assertNoContent();

        expect(SharedFlight::query()->exists())->toBeFalse();
    });

    it('refuses anyone but the owner', function () {
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->actingAs(User::factory()->create())->deleteJson(route('flights.destroy', $flight->token))->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->deleteJson(route('flights.destroy', $flight->token))->assertUnauthorized();

        expect(SharedFlight::query()->exists())->toBeTrue();
    });

    it('deletes the links of a deleted account', function () {
        $flight = SharedFlight::query()->create(['game_seat_id' => finishedFlight($this->player)->id]);

        $this->actingAs($this->player)->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

        $this->get(route('flights.show', $flight->token))->assertNotFound();
        $this->assertModelMissing($flight);
    });
});

describe('the profile top', function () {
    it('shows the latest finished game with a longest route of 1 car or more', function () {
        finishedFlight($this->player, ['stenpiren-jarntorget']);
        $this->travel(1)->minutes();
        finishedFlight($this->player, ['jarntorget-vasaplatsen']);
        $this->travel(1)->minutes();
        finishedFlight($this->player, []);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page
            ->where('flight.routes.0.id', 'jarntorget-vasaplatsen')
            ->where('flight.length', 2));
    });

    it('keeps the line map at the top without such a game', function () {
        finishedFlight($this->player, []);

        $this->actingAs($this->player)->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('flight', null));
    });
});
