<?php

use App\Enums\GameStatus;
use App\Games\FourFevers\Role;
use App\Models\Game;
use App\Models\User;
use Tests\Fixtures\Games\CounterGame;

/** The fields of a solo match. A room has more after them. */
const MATCH_FIELDS = [
    'id', 'version', 'status', 'difficulty', 'seat', 'seats', 'activeSeat', 'seatToAct', 'phase', 'actionsLeft', 'turns', 'pieces', 'fevers', 'cured',
    'stations', 'outbreaks', 'infectionStep', 'infectionRate', 'infectionCardsLeft', 'epidemicsLeft', 'isStationFlightUsed', 'playerDiscard', 'infectionDiscard', 'playerDeckCount', 'infectionDeckCount',
    'quietNights', 'question', 'forecast', 'loss', 'legalActions', 'taken', 'events',
];

const SEAT_FIELDS = ['name', 'avatar', 'botLevel', 'role', 'cityId', 'cards', 'storedEvent'];

/**
 * @param  array<string, mixed>  $match  As it was sent.
 */
function expectNoSecrets(array $match, Game $game): void
{
    $names = [];
    array_walk_recursive($match, function (mixed $value, int|string $name) use (&$names) {
        $names[] = $name;
    });

    expect(json_encode($match))->not->toContain($game->seed)
        ->and(array_intersect($names, ['seed', 'shuffleCount', 'playerDeck', 'infectionDeck', 'earlier']))->toBe([]);
}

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

    $page = $this->get(route('four-fevers.matches.show', $game))->assertOk();
    $json = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk();

    foreach ([$page->inertiaProps('match'), $json->json()] as $match) {
        expect(array_keys($match))->toBe(MATCH_FIELDS)
            ->and(array_keys($match['seats'][0]))->toBe(SEAT_FIELDS);
        expectNoSecrets($match, $game);
    }
});

it('sends these fields too for a room, and never the seed or a deck', function () {
    $game = $this->startRoom(['Anna', 'Bo'], 1);

    $page = $this->playAs($game, 1)->get(route('four-fevers.matches.show', $game))->assertOk();
    $json = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk();

    foreach ([$page->inertiaProps('match'), $json->json()] as $match) {
        expect(array_keys($match))->toBe([...MATCH_FIELDS, 'channel', 'serverTime', 'clock', 'holders', 'canWait', 'forecastDraft', 'missedTurns', 'actedVersion', 'hasPassed', 'botTurn'])
            ->and(array_keys($match['seats'][0]))->toBe([...SEAT_FIELDS, 'heldByBot']);
        expectNoSecrets($match, $game);
    }
});

it('tells a room whom it waits for and until when, who can play an event and who can press "Wait"', function () {
    $this->freezeSecond();
    $game = $this->roomAt(['Anna', 'Bo', 'Cia'], [
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
        [Role::Medic, 'goteborg', ['airlift']],
    ], activeSeat: 1);
    $game->seats[0]->update(['missed_turns' => 1]);
    $this->travel(20)->seconds();

    $seen = $this->seenBy($game, 0);
    expect($seen)->toMatchArray([
        'channel' => "games.{$game->id}",
        'serverTime' => now()->toJSON(),
        'clock' => ['seat' => 1, 'kind' => 'turn', 'endsAt' => now()->addSeconds(160)->toJSON()],
        'holders' => [2, 0],
        'canWait' => true,
        'forecastDraft' => null,
        'missedTurns' => 1,
    ])->and(array_column($seen['seats'], 'heldByBot'))->toBe([false, false, false])
        ->and($this->seenBy($game, 1)['canWait'])->toBeFalse();

    $this->playAs($game, 0)->sendPause($game, $game->version, true)
        ->assertOk()
        ->assertJsonPath('canWait', false)
        ->assertJsonPath('clock', ['seat' => 0, 'kind' => 'event', 'endsAt' => now()->addSeconds(30)->toJSON()]);
    expect($this->seenBy($game, 2))->canWait->toBeTrue()->legalActions->toBe([]);

    $this->playAs($game, 2)->delete(route('four-fevers.matches.seat.destroy', $game));
    $seen = $this->seenBy($game, 0);
    expect(array_column($seen['seats'], 'heldByBot'))->toBe([false, false, true])
        ->and($seen['holders'])->toBe([0]);
});

it('tells a person in a room the version of their own last move, whatever others change', function () {
    $game = $this->roomAt(['Anna', 'Bo'], [
        [Role::Scientist, 'goteborg', []],
        [Role::Medic, 'goteborg', ['one-quiet-night']],
    ]);
    $seen = $game->version;
    expect($this->seenBy($game, 0)['actedVersion'])->toBeLessThan($seen);

    $this->playAs($game, 1)->sendPause($game, $seen, true)->assertOk();
    expect($this->seenBy($game, 0))->version->toBe($seen + 1)->actedVersion->toBeLessThan($seen);

    $this->playAs($game, 1)->sendPause($game, $seen + 1, false)->assertOk()->assertJsonPath('actedVersion', 0);
    $this->playAs($game, 0)->sendAction($game, $seen + 2, 0)->assertOk()->assertJsonPath('actedVersion', $seen + 2);
    expect($this->seenBy($game, 1)['actedVersion'])->toBe(0);
});

it('sends a person in a room the list that their move is taken from', function () {
    // In a solo match "go on" would be in the list too.
    $game = $this->roomAt(['Anna'], [[Role::Scientist, 'goteborg', ['one-quiet-night']], [Role::Medic, 'goteborg', []]], activeSeat: 1);

    $seen = $this->seenBy($game, 0);
    expect($seen['legalActions'])->toBe([['kind' => 'play_event', 'event' => 'one-quiet-night', 'pawn' => null, 'cityId' => null, 'movedFrom' => null]])
        ->and($seen['clock'])->toMatchArray(['seat' => null, 'kind' => 'pause']);
    $this->sendAction($game, $game->version, 1)->assertUnprocessable();

    $this->postJson(route('four-fevers.matches.actions.store', $game), ['version' => $game->version, 'action' => 0])
        ->assertOk()
        ->assertJsonPath('quietNights', 1);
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
