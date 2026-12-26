<?php

use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\GuidedGame;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\State\SeatState;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

/**
 * @return array<string, mixed> The guide prop of the page.
 */
function guideProp(): array
{
    $guide = null;

    test()->get(route('destination-goteborg.how-to-play'))
        ->assertOk()
        ->assertInertia(function (Assert $page) use (&$guide) {
            $guide = $page->component('destination-goteborg/pages/games/guide')->toArray()['props']['guide'];
        });

    return $guide;
}

it('shows the guide with the map, the rules and the start of the game', function () {
    $this->get(route('destination-goteborg.how-to-play'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('destination-goteborg/pages/games/guide')
            ->has('map.routes')
            ->where('rules.closedParallelSeats', 3)
            ->where('guide.start.isRoom', true)
            ->where('guide.start.deadline', null)
            ->where('guide.start.view.seat', 0)
            ->where('guide.start.view.phase', 'starting_trips')
            ->where('guide.start.view.offeredTrips', ['t02', 't05', 't32'])
            ->where('guide.start.seats.0.name', 'You')
            ->where('guide.start.seats.1.name', 'Anna')
            ->where('guide.start.seats.2.name', 'Erik')
            ->where('guide.start.seats.1.botLevel', 'easy')
            ->where('guide.start.seats.0.avatar', null)
            ->where('guide.start.seats.1.avatar', null)
            ->where('guide.start.seats.2.avatar', null)
            ->has('guide.moves', 5));
});

it('names the scripted move of each step among the legal actions of the position it waits on', function () {
    $guide = guideProp();
    $waitsOn = $guide['start'];
    $expected = [];

    foreach ($guide['moves'] as $step => $move) {
        $expected[$step] = $waitsOn['legalActions'][$move['action']];
        $waitsOn = Arr::last($move['positions']);
    }

    expect($expected)->toBe([
        2 => ['kind' => 'keep_trips', 'tripIds' => ['t02', 't05']],
        3 => ['kind' => 'draw_face_up', 'index' => 1],
        4 => ['kind' => 'draw_blind'],
        5 => ['kind' => 'claim_route', 'routeId' => 'hjalmar-brantingsplatsen-brunnsparken-a', 'type' => '5', 'taxis' => 0],
        6 => ['kind' => 'claim_route', 'routeId' => 'jarntorget-brunnsparken-a', 'type' => '1', 'taxis' => 1],
    ]);
});

it('sends one position for the person\'s move and one for each bot action, in versions that follow each other', function () {
    $guide = guideProp();

    expect(array_map(fn (array $move) => count($move['positions']), $guide['moves']))->toBe([2 => 1, 3 => 1, 4 => 4, 5 => 4, 6 => 1])
        ->and(array_column(array_merge(...array_column($guide['moves'], 'positions')), 'version'))->toBe(range(2, 12))
        ->and($guide['moves'][4]['positions'][3]['view']['activeSeat'])->toBe(0)
        ->and(array_column($guide['moves'][6]['positions'][0]['events'], 'type'))->toBe(['route_claimed'])
        ->and($guide['moves'][6]['positions'][0]['completedTripIds'])->toBe(['t02']);
});

it('stores nothing and sets no guest cookie', function () {
    $writes = [];
    DB::listen(function ($query) use (&$writes) {
        if (! str_starts_with(strtolower(ltrim($query->sql)), 'select')) {
            $writes[] = $query->sql;
        }
    });

    $this->get(route('destination-goteborg.how-to-play'))->assertOk()->assertCookieMissing('guest');

    expect($writes)->toBe([]);
    $this->assertDatabaseEmpty('games');
    $this->assertDatabaseEmpty('game_seats');
    $this->assertDatabaseEmpty('game_events');
});

it('keeps the bots\' cards and trips secret', function () {
    $guide = guideProp();
    $sent = json_encode($guide, JSON_THROW_ON_ERROR);
    $map = app(GameMap::class);
    $script = new GuidedGame(app(Engine::class), $map);
    $botTrips = [];

    foreach ([$script->start(), ...array_merge(...array_values($script->play()))] as $transition) {
        foreach ([1, 2] as $bot) {
            $seat = $transition->state->seats[$bot];
            array_push($botTrips, ...$seat->trips, ...$seat->offeredTrips);
        }
    }

    $positions = [$guide['start'], ...array_merge(...array_column($guide['moves'], 'positions'))];
    $botDraws = array_filter(
        array_merge(...array_column($positions, 'events')),
        fn (array $event) => $event['type'] === 'blind_card_drawn' && $event['data']['seat'] !== 0,
    );

    expect(array_filter(array_unique($botTrips), fn (string $tripId) => str_contains($sent, "\"{$tripId}\"")))->toBe([])
        ->and($botDraws)->not->toBe([])
        ->and(array_filter($botDraws, fn (array $event) => isset($event['data']['type'])))->toBe([])
        ->and(array_unique(array_merge(...array_map(fn (array $position) => array_merge(...array_map(array_keys(...), $position['view']['seats'])), $positions))))
        ->not->toContain('cards')
        ->and($sent)->not->toContain('"deck"')
        ->and(array_map(fn (SeatState $seat) => count($seat->cards), $script->start()->state->seats))->toBe([4, 4, 4]);
});

it('is behind the site password', function () {
    config(['site.password' => 'secret']);

    $this->get(route('destination-goteborg.how-to-play'))->assertRedirect(route('site-password.show'));
});
