<?php

use App\Game\State\SeatState;
use App\Models\Game;
use Illuminate\Testing\TestResponse;

/**
 * Every field that the browser may receive, by the object it is in. A * stands for each item of a list; actions are
 * listed by kind and events by type. A new field belongs here only when it is no secret.
 */
const PUBLIC_FIELDS = [
    '' => ['id', 'version', 'view', 'seats', 'legalActions', 'completedTripIds', 'events', 'results'],
    'view' => [
        'seat', 'phase', 'activeSeat', 'turnOrder', 'turnsLeft', 'faceUp', 'deckCount', 'discardCount', 'tripDeckCount',
        'cards', 'trips', 'offeredTrips', 'seats',
    ],
    'view.seats.*' => ['carsLeft', 'score', 'cardCount', 'tripCount', 'claims', 'trips'],
    'view.seats.*.claims.*' => ['routeId', 'type', 'taxis'],
    'seats.*' => ['name', 'botLevel'],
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
 * @param  array<string, mixed>  $sent  The game as the browser receives it.
 * @return list<string> What the browser should not have received.
 */
function leaks(array $sent, Game $game): array
{
    $state = $game->state;
    $json = json_encode($sent, JSON_THROW_ON_ERROR);
    $leaks = unlistedFields($sent);

    $secretTrips = array_merge($state->tripDeck, ...array_map(
        fn (SeatState $seat) => [...$seat->trips, ...$seat->offeredTrips],
        array_slice($state->seats, 1),
    ));

    foreach ([$state->seed, ...$secretTrips] as $secret) {
        if (str_contains($json, "\"{$secret}\"")) {
            $leaks[] = "value {$secret}";
        }
    }

    if ($sent['view']['cards'] !== array_column($state->seats[0]->cards, 'value')) {
        $leaks[] = 'cards that are not the person\'s own';
    }

    foreach ($sent['events'] as $event) {
        $fieldsForOthers = match ($event['type']) {
            'blind_card_drawn' => ['seat'],
            'trips_offered', 'trips_kept' => ['seat', 'count'],
            default => null,
        };

        if ($fieldsForOthers !== null && $event['data']['seat'] !== 0 && array_keys($event['data']) !== $fieldsForOthers) {
            $leaks[] = "private data in {$event['type']}";
        }

        if ($event['type'] === 'game_started' && $event['data']['cards'] !== $sent['view']['cards']) {
            $leaks[] = 'another seat\'s starting cards';
        }
    }

    return $leaks;
}

it('sends no secret at any step of a full game and everything at the end', function () {
    $game = $this->startGame('normal', 'easy', 'normal');
    $steps = 0;

    $check = function (array $sent) use ($game): void {
        expect(leaks($sent, $game->refresh()))->toBe([]);
    };
    $check($this->get(route('games.show', $game))->inertiaProps('game'));

    $last = $this->playToTheEnd($game, function (TestResponse $response) use ($game, $check, &$steps): void {
        $version = $response->json('version');
        $page = $this->get(route('games.show', $game))->assertOk();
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

    $seats = $game->refresh()->state->seats;

    expect($steps)->toBeGreaterThan(5)
        ->and(array_column($last->json('view.seats'), 'trips'))->toBe(array_column($seats, 'trips'))
        ->and(array_map(
            fn (array $result) => count($result['completedTripIds']) + count($result['missedTripIds']),
            $last->json('results'),
        ))->toBe(array_map(fn (SeatState $seat) => count($seat->trips), $seats))
        ->and($last->json('completedTripIds'))->toBe(array_merge(...array_column($last->json('results'), 'completedTripIds')))
        ->and(unlistedFields($last->json()))->toBe([]);
});
