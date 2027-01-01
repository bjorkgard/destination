<?php

use App\Games\FourFevers\Engine;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\GuidedMatch;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\FourFevers\PublicFourFevers;

const GUIDE_PAGES = ['the rules' => 'four-fevers.how-to-play', 'the guided match' => 'four-fevers.how-to-play.match'];

/**
 * What the page of the guided match gets, for the test of that page. Regenerate it with
 * `GOLDEN_UPDATE=1 php artisan test --compact tests/Feature/Games/FourFevers/GuideTest.php`.
 */
const SAVED_GUIDE = 'tests/Fixtures/Games/FourFevers/guide.json';

beforeEach(function () {
    $this->actingAsTester = fn () => $this->actingAs(User::factory()->betaTester()->create());
    $this->guide = fn (): array => ($this->actingAsTester)()->get(route('four-fevers.how-to-play.match'))->assertOk()->inertiaProps('guide');
});

it('shows a tester the rules with the numbers of the game', function () {
    ($this->actingAsTester)()->get(route('four-fevers.how-to-play'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/how-to-play')
            ->where('rules', [
                'cures' => 4,
                'outbreaks' => 8,
                'actions' => 4,
                'cardsPerDraw' => 2,
                'handLimit' => 7,
                'piecesPerFever' => 24,
                'piecesPerCity' => 3,
                'stations' => 6,
                'cardsForCure' => 5,
                'infectionRates' => [2, 2, 2, 3, 3, 4, 4],
            ])
            ->where('difficulties', [
                ['value' => 'introductory', 'epidemicCards' => 4],
                ['value' => 'standard', 'epidemicCards' => 5],
                ['value' => 'heroic', 'epidemicCards' => 6],
            ])
            ->missing('map'));
});

it('shows a tester the guided match with the map, the rules and the start', function (string $locale, string $you) {
    ($this->actingAsTester)()->get(route('four-fevers.how-to-play.match'), ['Accept-Language' => $locale])
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('four-fevers/pages/guide')
            ->has('map.cities', 48)
            ->where('rules.epidemicCards', 4)
            ->where('guide.start.version', 1)
            ->where('guide.start.turns', 4)
            ->where('guide.start.seat', 0)
            ->where('guide.start.seats', fn ($seats) => $seats->pluck('name')->all() === [$you, 'Anna', 'Erik']
                && $seats->pluck('role')->all() === ['scientist', 'operations-expert', 'medic'])
            ->where('guide.start.events', [])
            ->has('guide.steps', 10));
})->with(['English' => ['en', 'You'], 'Swedish' => ['sv', 'Du']]);

it('answers 404 to a guest and to a user without beta access while the game is in beta', function (string $page, bool $isLoggedIn) {
    if ($isLoggedIn) {
        $this->actingAs(User::factory()->create());
    }

    $this->get(route($page))->assertNotFound();
})->with(GUIDE_PAGES)->with(['a guest' => false, 'a user without beta access' => true]);

it('lets a guest in once the game is released, sets no guest cookie and stores nothing', function (string $page) {
    $this->app->bind(FourFevers::class, PublicFourFevers::class);
    $writes = [];
    DB::listen(function ($query) use (&$writes) {
        if (! str_starts_with(strtolower(ltrim($query->sql)), 'select')) {
            $writes[] = $query->sql;
        }
    });

    $this->get(route($page))->assertOk()->assertCookieMissing('guest');

    expect($writes)->toBe([]);
    $this->assertDatabaseEmpty('games');
    $this->assertDatabaseEmpty('game_seats');
    $this->assertDatabaseEmpty('game_events');
})->with(GUIDE_PAGES);

it('points at the move of each step among the actions of the position before it', function () {
    $guide = ($this->guide)();
    $drive = fn (string $cityId): array => ['kind' => 'move', 'way' => 'drive-or-ferry', 'cityId' => $cityId, 'pawn' => null, 'card' => null, 'cost' => null];

    $before = $guide['start'];
    $moves = [];

    foreach ($guide['steps'] as $step) {
        $moves[] = $step['action'] === null ? null : $before['legalActions'][$step['action']];
        $before = $step['position'];
    }

    expect($moves)->toBe([
        $drive('rotterdam'),
        ['kind' => 'treat', 'fever' => 'glass'],
        $drive('goteborg'),
        ['kind' => 'share_knowledge', 'card' => 'goteborg', 'giver' => 1, 'receiver' => 0],
        ['kind' => 'go_on'],
        ['kind' => 'go_on'],
        ['kind' => 'go_on'],
        ['kind' => 'go_on'],
        null,
        ['kind' => 'find_cure', 'cards' => ['goteborg', 'porto', 'prague', 'riga'], 'fever' => 'glass'],
    ]);
});

it('stops when the person cannot do what the script says, which the page would take for "Next"', function () {
    $map = File::json(resource_path('games/four-fevers/map.json'));
    $map['links'] = array_values(array_filter($map['links'], fn (array $link) => [$link['from'], $link['to']] !== ['goteborg', 'rotterdam']));
    $this->app->when(GuidedMatch::class)->needs(Engine::class)->give(fn () => new Engine(WorldMap::resolve(new WorldMap, $this->app)));
    $this->app->instance(Engine::class, new Engine(CityMap::fromArray($map)));
    $this->withoutExceptionHandling();

    expect($this->guide)->toThrow(LogicException::class, 'The person cannot do step 1 of the guide.');
});

it('sends one position for each step, with its own events and the actions of the turn', function () {
    $positions = array_column(($this->guide)()['steps'], 'position');
    $types = fn (string $field): array => array_map(fn (array $position) => array_column($position[$field], 'type'), $positions);
    $ofBot = ['passed', 'cards_drawn', 'spread_started', 'city_infected', 'city_infected', 'turn_started'];

    expect(array_column($positions, 'version'))->toBe(range(2, 11))
        ->and(array_column($positions, 'turns'))->toBe([4, 4, 4, 4, 4, 4, 4, 5, 7, 7])
        ->and($types('events'))->toBe([
            ['pawn_moved'],
            ['fever_treated'],
            ['pawn_moved'],
            ['share_asked', 'card_shared'],
            ['cards_drawn'],
            ['spread_started'],
            ['city_infected'],
            ['city_infected', 'outbreak', 'turn_started'],
            ['pawn_moved', ...$ofBot, 'pawn_moved', 'fever_treated', ...$ofBot],
            ['cure_found'],
        ])
        ->and(array_column(array_merge(...array_column($positions, 'events')), 'sequence'))->toBe(range(1, 27))
        ->and($types('taken'))->toBe([
            ['pawn_moved'],
            ['pawn_moved', 'fever_treated'],
            ['pawn_moved', 'fever_treated', 'pawn_moved'],
            ...array_fill(0, 4, ['pawn_moved', 'fever_treated', 'pawn_moved', 'card_shared']),
            [],
            [],
            ['cure_found'],
        ]);
});

it('sends the same fields as a real match', function () {
    $guide = ($this->guide)();
    $game = $this->playAsGuest()->startMatch(2);
    $match = $this->get(route('four-fevers.matches.show', $game))->assertOk()->inertiaProps('match');

    foreach ([$guide['start'], ...array_column($guide['steps'], 'position')] as $position) {
        expect(array_keys($position))->toBe(array_keys($match))
            ->and(array_map(array_keys(...), $position['seats']))->toBe(array_map(array_keys(...), $match['seats']));
    }
});

it('never sends the seed or a deck', function () {
    $guide = ($this->guide)();

    $names = [];
    array_walk_recursive($guide, function (mixed $value, int|string $name) use (&$names) {
        $names[] = $name;
    });

    expect(json_encode($guide))->not->toContain(app(GuidedMatch::class)->start()->seed)
        ->not->toContain('"playerDeck"')
        ->not->toContain('"infectionDeck"')
        ->and(array_intersect($names, ['seed', 'shuffleCount', 'knownLayers']))->toBe([]);
});

it('sends what the test of the page reads', function () {
    $page = ($this->actingAsTester)()->get(route('four-fevers.how-to-play.match'))->assertOk();
    $encode = fn (mixed $value): string => json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    ['start' => $start, 'steps' => $steps] = $page->inertiaProps('guide');
    // A line for each position, so that a change can be read.
    $sent = "{\"guide\": {\"start\": {$encode($start)}, \"steps\": [\n"
        .implode(",\n", array_map($encode, $steps))
        ."\n]},\n\"map\": {$encode($page->inertiaProps('map'))},\n\"rules\": {$encode($page->inertiaProps('rules'))}}\n";

    if (getenv('GOLDEN_UPDATE') === '1') {
        file_put_contents(base_path(SAVED_GUIDE), $sent);
    }

    expect($sent)->toBe(file_get_contents(base_path(SAVED_GUIDE)), 'The saved guide differs from what the page now gets. Regenerate it as the top of this file says, and then make the page follow.');
});
