<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\FourFevers;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\User;

it('shows the start page', function () {
    $this->playAsGuest()->get(route('four-fevers.play.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('four-fevers/pages/play')->where('difficulties', [
            ['value' => 'introductory', 'epidemicCards' => 4],
            ['value' => 'standard', 'epidemicCards' => 5],
            ['value' => 'heroic', 'epidemicCards' => 6],
        ]));
});

it('sends the rules in numbers with the page, with the Epidemic cards of the difficulty', function (string $difficulty, int $epidemicCards) {
    $game = $this->playAsGuest()->startMatch(difficulty: $difficulty);

    $this->get(route('four-fevers.matches.show', $game))->assertInertia(fn ($page) => $page->where('rules', [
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
        'epidemicCards' => $epidemicCards,
    ]));
})->with([['introductory', 4], ['standard', 5], ['heroic', 6]]);

it('sends the map with the page, with the name places of the language, and never with a move', function () {
    $game = $this->playAsGuest()->startMatch();
    $address = route('four-fevers.matches.show', $game);
    $map = $this->get($address)->assertOk()->inertiaProps('map');
    $cities = array_column($map['cities'], null, 'id');
    $links = collect($map['links']);
    $swedish = array_column($this->withCookie('locale', 'sv')->get($address)->inertiaProps('map')['cities'], null, 'id');

    expect($map['cities'])->toHaveCount(48)
        ->and($map['links'])->toHaveCount(90)
        ->and(array_keys($cities['prague']))->toBe(['id', 'name', 'region', 'x', 'y', 'labels'])
        ->and($cities['prague']['labels'])->toEqual(array_fill_keys(['0.55', '0.60', '0.70', '0.75'], ['side' => 'e', 'push' => 0.5]))
        ->and($swedish['prague']['labels'])->toEqual(array_fill_keys(['0.55', '0.60', '0.70', '0.75'], ['side' => 's', 'push' => 0.5]))
        // Only one scale differs.
        ->and($swedish['krakow']['labels'])->toEqual([...$cities['krakow']['labels'], '0.55' => ['side' => 'n', 'push' => 0.65]])
        ->and($links->firstWhere('curve', '!==', null))->toBe(['from' => 'vancouver', 'to' => 'panama-city', 'kind' => 'sea', 'curve' => [70, 431.5], 'edges' => null])
        ->and($links->whereNotNull('edges'))->toHaveCount(3)
        ->and($this->getJson(route('four-fevers.matches.state.show', $game))->json())->not->toHaveKeys(['map', 'rules']);
});

it('starts a match with its bots, their level and the difficulty, each in its own place', function (int $bots, string $difficulty) {
    $response = $this->playAsGuest()->post(route('four-fevers.play.store'), ['bots' => array_fill(0, $bots, 'easy'), 'difficulty' => $difficulty]);

    $game = Game::query()->sole();
    $response->assertRedirect(route('four-fevers.matches.show', $game));
    expect(MatchState::of($game)->position->difficulty)->toBe(Difficulty::from($difficulty))
        ->and($game->seats->pluck('bot_level')->all())->toBe([null, ...array_fill(0, $bots, BotLevel::Easy)]);
})->with([
    'one bot' => [1, 'introductory'],
    'two bots' => [2, 'standard'],
    'three bots' => [3, 'heroic'],
]);

it('saves the match with its key, versions, seed and seats, and the deal in the open part of the first event', function () {
    $game = $this->playAsGuest()->startMatch(2);

    $position = MatchState::of($game)->position;
    $first = $game->events()->orderBy('sequence')->first();

    expect($game)
        ->board_game_key->toBe('four-fevers')
        ->board_game_version->toBe(app(FourFevers::class)->version())
        ->map_version->toBe(WorldMap::VERSION)
        ->status->toBe(GameStatus::Playing)
        ->version->toBe(1)
        ->code->toBeNull()
        ->seed->toMatch('/^[0-9a-f]{64}$/')
        ->and($position->seed)->toBe($game->seed)
        ->and($position->seats)->toHaveCount(3)
        ->and($game->seats->pluck('seat')->all())->toBe([0, 1, 2])
        ->and($game->seats->pluck('is_host')->all())->toBe([true, false, false])
        ->and($game->seats->pluck('guest_hash')->all())->toBe([$this->guestHash('me'), null, null])
        ->and($first->only('sequence', 'version', 'type', 'private'))->toBe(['sequence' => 1, 'version' => 1, 'type' => 'game_started', 'private' => []])
        ->and(array_keys($first->public))->toEqualCanonicalizing(['roles', 'hands', 'fevers', 'infected', 'startingSeat']);
});

it('gives the seat to the account of a player who is logged in', function () {
    $player = User::factory()->betaTester()->create(['handle' => 'Åsa']);

    $seat = $this->actingAs($player)->startMatch()->seats[0];

    expect($seat->only('user_id', 'guest_hash', 'name'))->toBe(['user_id' => $player->id, 'guest_hash' => null, 'name' => 'Åsa']);
});

it('leaves every new match waiting for the person, or finished', function () {
    $this->playAsGuest();

    // Any seat can start, so some of these begin with a bot.
    foreach (range(1, 10) as $_) {
        $match = $this->getJson(route('four-fevers.matches.state.show', $this->startMatch(3)))->json();

        expect($match['status'] === 'finished' || $match['legalActions'] !== [])->toBeTrue();
    }
});

it('refuses a start that is not possible', function (array $input, string $field) {
    $this->playAsGuest()->post(route('four-fevers.play.store'), [...['bots' => ['easy'], 'difficulty' => 'standard'], ...$input])
        ->assertSessionHasErrors($field);

    $this->assertDatabaseCount('games', 0);
})->with([
    'no bots' => [['bots' => []], 'bots'],
    'four bots' => [['bots' => ['easy', 'easy', 'easy', 'easy']], 'bots'],
    'a level without a bot' => [['bots' => ['easy', 'normal']], 'bots.1'],
    'a difficulty as a level' => [['bots' => ['standard']], 'bots.0'],
    'no difficulty' => [['difficulty' => null], 'difficulty'],
    'an unknown difficulty' => [['difficulty' => 'easy'], 'difficulty'],
]);
