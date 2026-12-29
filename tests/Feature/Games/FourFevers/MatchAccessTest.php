<?php

use App\Enums\GameStatus;
use App\Games\FourFevers\Role;
use App\Models\User;
use Tests\Fixtures\Games\CounterGame;

it('answers a stranger with 404', function () {
    $game = $this->playAsGuest()->startMatch();

    $this->playAsGuest('a stranger')->assertHasNoMatch($game);
    $this->actingAs(User::factory()->create())->assertHasNoMatch($game);
    expect($game->fresh()->version)->toBe(1);
});

it('answers 404 for a match of another game, even to a seat in it', function () {
    $game = CounterGame::createMatch(GameStatus::Playing);
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);

    $this->playAsGuest()->assertHasNoMatch($game);
    expect($game->fresh()->state)->toBe(['count' => 0]);
});

it('answers 404 to a guest and to a player without beta access while the game is in beta', function (bool $isLoggedIn) {
    if ($isLoggedIn) {
        $this->actingAs(User::factory()->create());
    }

    $this->get(route('four-fevers.play.create'))->assertNotFound();
    $this->post(route('four-fevers.play.store'), ['bots' => ['easy'], 'difficulty' => 'standard'])->assertNotFound();

    $this->assertDatabaseCount('games', 0);
})->with(['a guest' => false, 'a player without beta access' => true]);

it('closes the match of a tester who loses beta access', function () {
    $this->artisan('games:sync')->assertSuccessful();
    $tester = User::factory()->betaTester()->create(['handle' => 'Åsa']);
    $game = $this->actingAs($tester)->startMatch();

    $tester->forceFill(['has_beta_access' => false])->save();

    $this->actingAs($tester->fresh())->assertHasNoMatch($game);
    $this->get(route('lobby'))->assertOk()
        ->assertInertia(fn ($page) => $page->where('games', fn ($games) => ! $games->pluck('name')->contains('Four Fevers')));
});

it('lets a player who is logged in reach the match from another browser', function () {
    $tester = User::factory()->betaTester()->create(['handle' => 'Åsa']);
    $game = $this->actingAs($tester)->withCookie('guest', hash('sha256', 'one'))->startMatch();

    $this->withCookie('guest', hash('sha256', 'another'))->get(route('four-fevers.matches.show', $game))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('four-fevers/pages/match')
            ->where('match.id', $game->id)
            ->where('match.seat', 0));
});

it('sends exactly these fields, and never the seed or a deck', function () {
    $game = $this->playAsGuest()->startMatch();
    $fields = [
        'id', 'version', 'status', 'difficulty', 'seat', 'seats', 'activeSeat', 'seatToAct', 'phase', 'actionsLeft', 'turns', 'pieces', 'fevers', 'cured',
        'stations', 'outbreaks', 'infectionStep', 'infectionRate', 'infectionCardsLeft', 'epidemicsLeft', 'isStationFlightUsed', 'playerDiscard', 'infectionDiscard', 'playerDeckCount', 'infectionDeckCount',
        'quietNights', 'question', 'forecast', 'loss', 'legalActions', 'taken', 'events',
    ];

    $page = $this->get(route('four-fevers.matches.show', $game))->assertOk();
    $json = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk();

    expect(array_keys($page->inertiaProps('match')))->toBe($fields)
        ->and(array_keys($json->json()))->toBe($fields)
        ->and(array_keys($json->json('seats.0')))->toBe(['name', 'avatar', 'botLevel', 'role', 'cityId', 'cards', 'storedEvent']);
    foreach ([$page->inertiaProps('match'), $json->json()] as $match) {
        $names = [];
        array_walk_recursive($match, function (mixed $value, int|string $name) use (&$names) {
            $names[] = $name;
        });

        expect(json_encode($match))->not->toContain($game->seed)
            ->and(array_intersect($names, ['seed', 'shuffleCount', 'playerDeck', 'infectionDeck', 'earlier']))->toBe([]);
    }
});

it('sends the events since the own last move, or after the version that is asked for', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
    ], activeSeat: 1, playerDeck: ['cebu', 'perth', 'hanoi', 'busan']);
    $this->choose($game, ['kind' => 'go_on'])->assertOk();
    $this->choose($game, ['kind' => 'go_on'])->assertOk();
    $types = fn (array $query): array => array_column($this->getJson(route('four-fevers.matches.state.show', [$game, ...$query]))->json('events'), 'type');

    expect($types([]))->toBe(['cards_drawn'])
        ->and($types(['since' => 1]))->toBe(['passed', 'cards_drawn'])
        ->and($types(['since' => 3]))->toBe([]);
});

it('lists the match in the lobby with its address, and shows the same position after a new visit', function () {
    $this->playAsGuest()->artisan('games:sync')->assertSuccessful();
    $game = $this->startMatch(2);
    $address = route('four-fevers.matches.show', $game);
    $before = $this->get($address)->assertOk()->inertiaProps('match');

    $this->get(route('lobby'))->assertOk()->assertInertia(fn ($page) => $page->where(
        'games',
        fn ($games) => array_column($games->firstWhere('name', 'Four Fevers')['openMatches'], 'address') === [$address],
    ));

    expect($this->get($address)->assertOk()->inertiaProps('match'))->toBe($before);
});
