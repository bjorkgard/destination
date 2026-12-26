<?php

use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Http\Resources\GameResource;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;

/**
 * @return array<string, mixed> Everything that is stored about a game.
 */
function storedRoom(Game $game): array
{
    return [
        $game->fresh()->getAttributes(),
        $game->seats()->get()->makeVisible('guest_hash')->toArray(),
        $game->events()->orderBy('sequence')->get()->toArray(),
    ];
}

it('gives each guest the view of their own seat', function () {
    $game = $this->startRoom(['Anna', 'Bo'], ['easy']);

    foreach (['Anna' => 0, 'Bo' => 2] as $person => $seat) {
        $sent = $this->actAsGuest($person)->get(route('destination-goteborg.matches.show', $game))->assertOk()->inertiaProps('game');

        expect($sent['view']['seat'])->toBe($seat)
            ->and($sent['view']['cards'])->toBe(array_column(MatchState::of($game)->seats[$seat]->cards, 'value'))
            ->and($sent['view']['offeredTrips'])->toBe(MatchState::of($game)->seats[$seat]->offeredTrips)
            ->and(array_column($sent['seats'], 'botLevel'))->toBe([null, 'easy', null])
            ->and($sent['legalActions'])->toHaveCount(4);
    }

    expect(MatchState::of($game)->seats[1]->offeredTrips)->toBe([]);
});

it('accepts simultaneous starting trips and changes nothing on a second press', function () {
    $game = $this->startRoom(['Anna', 'Bo', 'Cia']);
    $version = $game->version;

    $this->actAsGuest('Bo')->sendAction($game, $version, 0)->assertOk()->assertJsonPath('version', $version + 1);
    $before = storedRoom($game);
    $this->sendAction($game, $version, 0)->assertConflict()->assertJsonPath('legalActions', []);
    $this->sendAction($game, $version + 1, 3)->assertConflict();
    expect(storedRoom($game))->toBe($before);

    $this->actAsGuest('Anna')->sendAction($game, $version, 9)->assertUnprocessable();
    $this->sendAction($game, $version, 3)->assertOk()->assertJsonPath('version', $version + 2);
    $this->actAsGuest('Cia')->sendAction($game, $version, 0)->assertOk()->assertJsonPath('view.phase', 'choose_action');
    $before = storedRoom($game);
    $this->sendAction($game, $version, 0)->assertConflict();

    expect(storedRoom($game))->toBe($before)
        ->and(array_map(fn ($seat) => count($seat->trips), MatchState::of($game->refresh())->seats))->toBe([3, 2, 2]);
});

it('accepts a move only from the person whose turn it is, with the current version', function () {
    $people = ['Anna', 'Bo'];
    $game = $this->startRoom($people, ['normal']);
    $this->keepStartingTrips($game, $people);
    $this->letBotsPlay($game);
    $mover = $this->personToAct($game);
    [$waiting] = array_values(array_diff($people, [$mover]));
    $before = storedRoom($game);

    $this->actAsGuest($waiting)->sendAction($game, $game->version, 0)->assertUnprocessable();
    $this->actAsGuest($mover)->sendAction($game, $game->version - 1, 0)->assertConflict();
    expect(storedRoom($game))->toBe($before);

    $this->sendAction($game, $game->version, 0)->assertOk();
    expect($game->refresh()->version)->toBe($before[0]['version'] + 1);
});

it('sends a guest their own name as "You" and the others by name', function () {
    $game = $this->startRoom(['Anna', 'Bo']);

    foreach (['Anna' => ['You', 'Bo'], 'Bo' => ['Anna', 'You']] as $person => $names) {
        $sent = $this->actAsGuest($person)->getJson(route('destination-goteborg.matches.state.show', $game))->assertOk()->json();

        expect(array_column($sent['seats'], 'name'))->toBe($names)
            ->and($sent['isRoom'])->toBeTrue();
    }
});

it('never sends events that are newer than the game they come with', function () {
    $game = $this->startRoom(['Anna', 'Bo']);
    $loaded = Game::query()->findOrFail($game->id);
    $this->actAsGuest('Bo')->sendAction($game, $game->version, 0)->assertOk();
    request()->attributes->set(IdentifyGuest::class, $this->guestHash('Anna'));

    $sent = GameResource::make($loaded)->resolve(request());

    expect($sent['version'])->toBe($game->version)
        ->and(array_column($sent['events'], 'type'))->not->toContain('trips_kept')->toContain('game_started');
});

it('sends the events after a version, or after the guest\'s own last move', function () {
    $people = ['Anna', 'Bo'];
    $game = $this->startRoom($people);
    $started = $game->version;
    $this->keepStartingTrips($game, $people);
    $state = fn (array $query = []) => collect($this->getJson(route('destination-goteborg.matches.state.show', [$game, ...$query]))->assertOk()->json('events'));

    $this->actAsGuest('Anna');
    expect($state()->pluck('type')->all())->toBe(['trips_kept', 'trips_kept'])
        ->and($state(['since' => $started + 1])->pluck('data.seat')->all())->toBe([1])
        ->and($state(['since' => 0])->pluck('sequence')->all())->toBe($game->events()->orderBy('sequence')->pluck('sequence')->all())
        ->and($state(['since' => $game->version])->all())->toBe([])
        ->and($state(['since' => PHP_INT_MAX])->all())->toBe([]);

    $this->actAsGuest('Bo');
    expect($state()->pluck('data.seat')->all())->toBe([1]);
});

it('gives the seat of a person who leaves to a bot for good', function () {
    $people = ['Anna', 'Bo', 'Cia'];
    $game = $this->startRoom($people);
    $this->keepStartingTrips($game, $people);
    $leaver = $this->personToAct($game);
    $seat = MatchState::of($game)->activeSeat;
    $version = $game->version;

    $this->actAsGuest($leaver)->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertRedirectToRoute('destination-goteborg.rooms.create');

    expect($game->refresh())
        ->version->toBe($version + 1)
        ->deadline_at->toBeNull()
        ->and(MatchState::of($game)->activeSeat)->toBe($seat);
    $this->letBotsPlay($game);
    expect(MatchState::of($game)->activeSeat)->not->toBe($seat)
        ->and($game->events()->where('version', $game->version)->where('public->seat', $seat)->exists())->toBeTrue();
    $this->get(route('destination-goteborg.matches.show', $game))->assertNotFound();
    $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertNotFound();
    $this->sendAction($game, $game->version, 0)->assertNotFound();
    $this->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertNotFound();
    $this->postJson(route('destination-goteborg.matches.seat.store', $game))->assertNotFound();
    expect($this->get(route('destination-goteborg.rooms.show', $game))->inertiaProps('status'))->toBe('started');

    $next = $this->personToAct($game);
    $this->actAsGuest($next)->getJson(route('destination-goteborg.matches.state.show', $game))
        ->assertOk()
        ->assertJsonPath("seats.{$seat}", ['name' => $leaver, 'avatar' => null, 'botLevel' => null, 'heldByBot' => true, 'left' => true])
        ->assertJsonPath('seats.'.MatchState::of($game)->activeSeat.'.left', false);
});

it('lets a Normal bot choose the starting trips of a person who leaves', function () {
    $game = $this->startRoom(['Anna', 'Bo']);
    $this->app->bind(EasyBot::class, fn () => throw new LogicException('An Easy bot played for a person.'));

    $this->actAsGuest('Anna')->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertRedirectToRoute('destination-goteborg.rooms.create');

    expect(MatchState::of($game->refresh())->seats[0])
        ->offeredTrips->toBe([])
        ->trips->not->toBe([]);
});

it('lets the bots finish the game when every person has left', function () {
    $game = $this->startRoom(['Anna', 'Bo'], ['easy']);

    $this->actAsGuest('Anna')->delete(route('destination-goteborg.matches.seat.destroy', $game));
    expect(MatchState::of($game->refresh())->phase)->toBe(Phase::StartingTrips)
        ->and(MatchState::of($game)->seats[0]->offeredTrips)->toBe([]);

    $this->actAsGuest('Bo')->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertRedirect();
    expect(MatchState::of($game->refresh())->phase)->toBe(Phase::ChooseAction);
    $this->letBotsPlay($game);

    expect(MatchState::of($game)->phase)->toBe(Phase::Finished)
        ->and($game->status->value)->toBe('finished');
});

it('keeps the result open when a person leaves after the end', function () {
    $game = $this->startGame('easy');
    $this->playToTheEnd($game);
    $before = storedRoom($game);

    $this->delete(route('destination-goteborg.matches.seat.destroy', $game))->assertRedirect();

    expect(storedRoom($game))->toBe($before);
    $this->get(route('destination-goteborg.matches.show', $game))->assertOk();
});
