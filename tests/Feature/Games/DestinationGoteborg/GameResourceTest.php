<?php

use App\Events\GameChanged;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Models\Game;
use App\Models\GameEvent;
use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;

/**
 * Every field that the browser may receive, by the object it is in. A * stands for each item of a list; actions are
 * listed by kind and events by type. A new field belongs here only when it is no secret.
 */
const PUBLIC_FIELDS = [
    '' => [
        'id', 'channel', 'isRoom', 'version', 'status', 'deadline', 'serverTime', 'missedTurns', 'isAccountSeat', 'view', 'seats',
        'legalActions', 'completedTripIds', 'events', 'results', 'flight', 'flightToken',
    ],
    'flight' => ['mapVersion', 'length', 'routes'],
    'flight.routes.*' => ['id', 'from', 'to', 'type'],
    'view' => [
        'seat', 'phase', 'activeSeat', 'turnOrder', 'turnsLeft', 'faceUp', 'deckCount', 'discardCount', 'tripDeckCount',
        'cards', 'trips', 'offeredTrips', 'seats',
    ],
    'view.seats.*' => ['carsLeft', 'score', 'cardCount', 'tripCount', 'claims', 'trips'],
    'view.seats.*.claims.*' => ['routeId', 'type', 'taxis'],
    'seats.*' => ['name', 'avatar', 'botLevel', 'heldByBot', 'left'],
    'legalActions.keep_trips' => ['kind', 'tripIds'],
    'legalActions.draw_face_up' => ['kind', 'index'],
    'legalActions.draw_blind' => ['kind'],
    'legalActions.claim_route' => ['kind', 'routeId', 'type', 'taxis'],
    'legalActions.draw_trips' => ['kind'],
    'legalActions.pass' => ['kind'],
    'events.*' => ['sequence', 'type', 'data'],
    'events.*.game_started' => ['turnOrder', 'cards', 'tripIds'],
    'events.*.trips_offered' => ['seat', 'count', 'tripIds'],
    'events.*.trips_kept' => ['seat', 'count', 'tripIds'],
    'events.*.face_up_card_drawn' => ['seat', 'type'],
    'events.*.blind_card_drawn' => ['seat', 'type'],
    'events.*.route_claimed' => ['seat', 'routeId', 'type', 'taxis', 'points'],
    'events.*.passed' => ['seat'],
    'events.*.row_filled' => ['faceUp'],
    'events.*.row_replaced' => ['faceUp'],
    'events.*.deck_shuffled' => ['count'],
    'events.*.last_round_started' => ['seat'],
    'results.*' => [
        'seat', 'score', 'placement', 'completedTripIds', 'missedTripIds', 'longestRoute', 'carsByType', 'routeIds',
    ],
    'results.*.longestRoute' => ['length', 'routeIds'],
    'results.*.carsByType' => ['1', '2', '3', '4', '5', '8', 'ferry', 'bike', 'taxi'],
    'room' => ['code', 'status', 'room', 'suggestedName'],
    'room.room' => ['id', 'channel', 'version', 'seats'],
    'room.room.seats.*' => ['id', 'name', 'botLevel', 'isHost', 'isYou'],
];

/**
 * @param  array<int|string, mixed>  $sent
 * @param  string  $path  The object that $sent is, as in PUBLIC_FIELDS.
 * @return list<string> The fields that are not listed for the object they are in.
 */
function unlistedFields(array $sent, string $path = ''): array
{
    $unlisted = array_is_list($sent) ? [] : array_map(
        fn (int|string $field) => "field {$path}.{$field}",
        array_values(array_diff(array_keys($sent), PUBLIC_FIELDS[$path] ?? [])),
    );

    foreach (array_filter($sent, is_array(...)) as $key => $child) {
        $name = match (true) {
            $path === 'events.*' => $sent['type'],
            is_string($key) => $key,
            default => $child['kind'] ?? '*',
        };

        array_push($unlisted, ...unlistedFields($child, ltrim("{$path}.{$name}", '.')));
    }

    return $unlisted;
}

/**
 * @param  list<array<string, mixed>>  $events  The events as the browser receives them.
 * @return list<string> What the browser should not have received, also after the end.
 */
function eventLeaks(array $events, Game $game, int $viewer): array
{
    $leaks = [];
    $ownStartingCards = $game->events->firstWhere('type', 'game_started')->private[$viewer]['cards'];

    foreach ($events as $event) {
        $fieldsForOthers = match ($event['type']) {
            'blind_card_drawn' => ['seat'],
            'trips_offered', 'trips_kept' => ['seat', 'count'],
            default => null,
        };

        if ($fieldsForOthers !== null && $event['data']['seat'] !== $viewer && array_keys($event['data']) !== $fieldsForOthers) {
            $leaks[] = "private data in {$event['type']}";
        }

        if ($event['type'] === 'game_started' && $event['data']['cards'] !== $ownStartingCards) {
            $leaks[] = 'another seat\'s starting cards';
        }
    }

    return $leaks;
}

/**
 * @param  array<string, mixed>  $sent  The game as the browser receives it.
 * @param  int  $viewer  The seat of the person who received it.
 * @return list<string> What the browser should not have received.
 */
function leaks(array $sent, Game $game, int $viewer = 0): array
{
    $state = MatchState::of($game);
    $json = json_encode($sent, JSON_THROW_ON_ERROR);
    $leaks = unlistedFields($sent);

    // A trip that this seat was once offered and gave back is no secret to it.
    $secretTrips = array_diff(
        array_merge($state->tripDeck, ...array_map(
            fn (SeatState $seat) => [...$seat->trips, ...$seat->offeredTrips],
            array_values(array_diff_key($state->seats, [$viewer => null])),
        )),
        $game->events->map(fn (GameEvent $event) => $event->private[$viewer]['tripIds'] ?? [])->flatten()->all(),
    );

    foreach ([$state->seed, ...$secretTrips] as $secret) {
        if (str_contains($json, "\"{$secret}\"")) {
            $leaks[] = "value {$secret}";
        }
    }

    if ($sent['view']['seat'] !== $viewer || $sent['view']['cards'] !== array_column($state->seats[$viewer]->cards, 'value')) {
        $leaks[] = 'cards that are not the person\'s own';
    }

    return [...$leaks, ...eventLeaks($sent['events'], $game, $viewer)];
}

it('sends no secret at any step of a full game and everything at the end', function () {
    $this->freezeTime();
    $game = $this->startGame('normal', 'easy', 'normal');
    $steps = 0;

    $check = function (array $sent) use ($game): void {
        expect(leaks($sent, $game->refresh()))->toBe([]);
    };
    $check($this->get(route('destination-goteborg.matches.show', $game))->inertiaProps('game'));

    $last = $this->playToTheEnd($game, function (TestResponse $response) use ($game, $check, &$steps): void {
        $version = $response->json('version');
        $page = $this->get(route('destination-goteborg.matches.show', $game))->assertOk();
        $conflict = $this->sendAction($game, $version - 1, 0)->assertConflict();
        $invalid = $this->sendAction($game, $version, 9999)->assertUnprocessable();

        foreach ([$response, $page, $conflict, $invalid] as $sent) {
            expect($sent->getContent())->not->toContain($game->seed);
        }

        expect(array_keys($invalid->json()))->toBe(['message', 'errors'])
            ->and($page->inertiaProps('game'))->toBe($response->json())
            ->and($conflict->json())->toBe($response->json());

        if ($response->json('results') === null) {
            $check($response->json());
            $steps++;
        }
    });

    $seats = MatchState::of($game->refresh())->seats;

    expect($steps)->toBeGreaterThan(5)
        ->and(array_column($last->json('view.seats'), 'trips'))->toBe(array_column($seats, 'trips'))
        ->and(array_map(
            fn (array $result) => count($result['completedTripIds']) + count($result['missedTripIds']),
            $last->json('results'),
        ))->toBe(array_map(fn (SeatState $seat) => count($seat->trips), $seats))
        ->and($last->json('completedTripIds'))->toBe(array_merge(...array_column($last->json('results'), 'completedTripIds')))
        ->and(unlistedFields($last->json()))->toBe([]);
});

it('sends nobody a secret of another seat at any step of a full game with three people and two bots', function () {
    $people = ['Anna', 'Bo', 'Cia'];
    $game = $this->startRoom($people, ['normal', 'easy']);
    $seats = $game->seats->pluck('seat', 'name');
    $broadcasts = $this->recordBroadcasts();
    $startedVersion = $game->version;
    $steps = 0;
    $checkedVersion = 0;

    while (true) {
        $game = Game::query()->with(['seats', 'events'])->findOrFail($game->id);
        $isFinished = MatchState::of($game)->phase === Phase::Finished;
        $neverSent = [$game->seed, ...$game->seats->pluck('guest_hash')->filter()];
        $responses = [];

        foreach ($people as $person) {
            $this->actAsGuest($person);
            $page = $this->get(route('destination-goteborg.matches.show', $game))->assertOk();
            $state = $this->getJson(route('destination-goteborg.matches.state.show', [$game, 'since' => $checkedVersion]))->assertOk();
            $conflict = $this->sendAction($game, MatchState::of($game)->phase === Phase::StartingTrips ? 0 : $game->version - 1, 9999);
            $takenBack = $this->postJson(route('destination-goteborg.matches.seat.store', $game))->assertOk()->assertJsonPath('version', $game->version);
            array_push($responses, $page, $state, $conflict, $takenBack, $this->get(route('destination-goteborg.rooms.show', $game))->assertRedirect());

            foreach ([$page->inertiaProps('game'), $state->json(), $conflict->json(), $takenBack->json()] as $sent) {
                if (isset($sent['view'])) {
                    expect($isFinished ? unlistedFields($sent) : leaks($sent, $game, $seats[$person]))->toBe([]);
                } else {
                    expect(array_keys($sent))->toBe(['message', 'errors']);
                }
            }
        }

        $this->actAsGuest('someone else');
        $room = $this->get(route('destination-goteborg.rooms.show', $game))->assertOk();
        expect($room->inertiaProps())->toMatchArray(['status' => 'started', 'room' => null]);
        array_push(
            $responses,
            $room,
            $this->get(route('destination-goteborg.matches.show', $game))->assertNotFound(),
            $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertNotFound(),
            $this->sendAction($game, $game->version, 0)->assertNotFound(),
            $this->postJson(route('destination-goteborg.matches.seat.store', $game))->assertNotFound(),
        );

        if (MatchState::isBotsTurn($game)) {
            $this->travel(2)->seconds();
            $this->runDueJobs();
        } elseif (! $isFinished) {
            $mover = $this->personToAct($game);
            $this->actAsGuest($mover);
            $actions = $this->getJson(route('destination-goteborg.matches.state.show', $game))->json('legalActions');
            $claims = array_keys(array_column($actions, 'kind'), 'claim_route');
            $action = Arr::random($claims ?: array_keys($actions)); // Claiming when possible keeps the game short.
            $responses[] = $invalid = $this->sendAction($game, $game->version, 9999)->assertUnprocessable();
            $responses[] = $accepted = $this->sendAction($game, $game->version, $action)->assertOk();
            expect(array_keys($invalid->json()))->toBe(['message', 'errors']);

            if ($accepted->json('results') === null) {
                expect(leaks($accepted->json(), $game->fresh(), $seats[$mover]))->toBe([]);
            }
        }

        foreach ($responses as $response) {
            foreach ($neverSent as $secret) {
                expect($response->getContent())->not->toContain($secret);
            }
        }

        if ($isFinished) {
            break;
        }

        $steps++;
        $checkedVersion = $game->version;
        $this->travel(10)->seconds(); // Stays below the limit for state requests.
    }

    // A step is one version, also when a bot made it, and all that is broadcast about it is its number.
    expect($steps)->toBeGreaterThan(20)
        ->and($broadcasts->getArrayCopy())->toBe(array_map(fn (int $version) => [
            'channels' => ["games.{$game->id}"],
            'event' => GameChanged::class,
            'payload' => ['version' => $version],
        ], range($startedVersion + 1, $game->version)));

    // The end reveals the trips, but not who drew what. The whole log from the start keeps that secret too.
    foreach ($people as $person) {
        $sent = $this->actAsGuest($person)->getJson(route('destination-goteborg.matches.state.show', [$game, 'since' => 0]))->assertOk()->json();

        expect($sent['events'])->toHaveCount($game->events->count())
            ->and(eventLeaks($sent['events'], $game, $seats[$person]))->toBe([]);
    }
});

it('sends no secret in a lobby, whoever asks', function () {
    $room = $this->createRoom(['Anna', 'Bo'], ['easy']);
    $hashes = $room->seats->pluck('guest_hash')->filter()->all();

    foreach (['Anna', 'Bo', 'someone else'] as $guest) {
        $response = $this->actAsGuest($guest)->get(route('destination-goteborg.rooms.show', $room))->assertOk();
        $sent = Arr::except($response->inertiaProps(), ['errors', 'name', 'version', 'auth', 'pageAppearance', 'locale', 'translations', 'sidebarOpen', 'seatLimits']);

        expect($hashes)->toHaveCount(2)
            ->and(unlistedFields($sent, 'room'))->toBe([]);

        foreach ($hashes as $hash) {
            expect($response->getContent())->not->toContain($hash);
        }

        $this->get(route('destination-goteborg.matches.show', $room))->assertNotFound();
        $this->getJson(route('destination-goteborg.matches.state.show', $room))->assertNotFound();
        $this->sendAction($room, $room->version, 0)->assertNotFound();
    }
});

it('sends the avatar of an account, and none for a guest, a bot or an account that is gone', function () {
    $game = $this->startRoom(['Anna', 'Bo', 'Cia'], ['easy']);
    $player = User::factory()->create(['avatar' => 'general/die']);
    $gone = User::factory()->create(['avatar' => 'general/rook']);
    $game->seats[1]->update(['user_id' => $player->id]);
    $game->seats[2]->update(['user_id' => $gone->id]);
    $gone->delete();

    $response = $this->actAsGuest('Anna')->getJson(route('destination-goteborg.matches.state.show', $game))->assertOk();

    expect(array_column($response->json('seats'), 'avatar'))->toBe([null, 'general/die', null, null])
        ->and(unlistedFields($response->json()))->toBe([]);

    foreach ([$player->name, $player->email, $player->handle] as $private) {
        expect($response->getContent())->not->toContain($private);
    }
});

it('sends an avatar of a game only to a viewer who may see that game', function () {
    registerBetaAvatar();
    $game = $this->startRoom(['Anna', 'Bo']);
    $game->seats[1]->update(['user_id' => User::factory()->betaTester()->create(['avatar' => 'configurable-game/token'])->id]);
    $url = route('destination-goteborg.matches.state.show', $game);

    $this->actAsGuest('Anna')->getJson($url)->assertOk()->assertJsonPath('seats.1.avatar', null);
    $this->actingAs(User::factory()->betaTester()->create())->getJson($url)->assertOk()
        ->assertJsonPath('seats.1.avatar', 'configurable-game/token');
});

it('reads the accounts of all seats in one query', function () {
    $game = $this->startRoom(['Anna', 'Bo', 'Cia', 'Dan', 'Eva']);
    $queries = function (array $seats) use ($game): int {
        foreach ($seats as $seat) {
            $game->seats[$seat]->update(['user_id' => User::factory()->create(['avatar' => 'general/die'])->id]);
        }

        $this->actAsGuest('Anna');
        DB::flushQueryLog();
        DB::enableQueryLog();
        $sent = $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertOk()->json('seats');
        DB::disableQueryLog();

        expect(array_filter(array_column($sent, 'avatar')))->not->toBe([]);

        return count(DB::getQueryLog());
    };

    expect($queries([1, 2]))->toBe($queries([3, 4, 0]));
});
