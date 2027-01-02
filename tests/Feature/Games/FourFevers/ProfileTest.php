<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\LeaveMatch;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->freezeSecond();
    $this->artisan('games:sync')->assertSuccessful();
    $this->player = User::factory()->betaTester()->create(['handle' => 'Åsa']);

    // A Standard match, won by the fourth cure. Only Static has no piece left on the board.
    $this->win = function () {
        $game = $this->matchAt([
            [Role::OperationsExpert, 'goteborg', ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']],
            [Role::Scientist, 'riga', []],
            [Role::Dispatcher, 'riga', []],
        ], cured: [Fever::Ember, Fever::Moss, Fever::Static], pieces: ['riga' => ['ember' => 1, 'glass' => 2, 'moss' => 1]], outbreaks: 2);
        $this->choose($game, ['kind' => 'find_cure', 'fever' => 'glass'])->assertOk()->assertJsonPath('status', 'finished');

        return $game->refresh();
    };
    // A Heroic match with one cure, lost because too few cards are left to draw.
    $this->loss = function () {
        $game = $this->matchAt([
            [Role::OperationsExpert, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Draw, playerDeck: ['cebu'], difficulty: Difficulty::Heroic, cured: [Fever::Moss], pieces: ['riga' => ['moss' => 1]], outbreaks: 5);
        $this->choose($game, ['kind' => 'go_on'])->assertOk()->assertJsonPath('loss', 'player-cards');

        return $game->refresh();
    };
    // The match that 1.12.0 saved, as it would be once it is over. The player was the Medic.
    $this->saved = function () {
        $saved = json_decode((string) file_get_contents(base_path('tests/Fixtures/Games/FourFevers/match-1.12.0.json')), true, flags: JSON_THROW_ON_ERROR);
        $game = Game::factory()->withBots(BotLevel::Easy)->create([
            'board_game_key' => 'four-fevers', 'status' => GameStatus::Finished, 'state' => $saved['state'],
        ]);
        $game->seats[0]->update(['user_id' => $this->player->id, 'placement' => 2, 'finished_at' => now()]);

        return $game;
    };
    $this->details = fn () => $this->get(route('profile'))->assertOk()->inertiaProps('details');
});

it('sums up the fevers, the outbreaks, the difficulties and the roles of a win and a loss', function () {
    $this->actingAs($this->player);
    ($this->loss)();
    ($this->win)();

    expect(($this->details)()['bots'])->toBe([
        'fevers' => [
            ['fever' => 'ember', 'cured' => 1, 'eradicated' => 0],
            ['fever' => 'glass', 'cured' => 1, 'eradicated' => 0],
            ['fever' => 'moss', 'cured' => 2, 'eradicated' => 0],
            ['fever' => 'static', 'cured' => 1, 'eradicated' => 1],
        ],
        'outbreaks' => 7,
        'difficulties' => [
            ['difficulty' => 'standard', 'games' => 1, 'wins' => 1],
            ['difficulty' => 'heroic', 'games' => 1, 'wins' => 0],
        ],
        'roles' => [['role' => 'operations-expert', 'games' => 2, 'wins' => 1]],
    ]);
});

it('lists the role that was played most first, and equal ones in the order of the game', function () {
    $this->actingAs($this->player);
    $roles = [Role::Scientist, Role::Medic, Role::Scientist, Role::Dispatcher];

    foreach ($roles as $role) {
        $game = ($this->saved)();
        $game->update(['state' => array_replace_recursive($game->state, ['position' => ['seats' => [['role' => $role->value]]]])]);
    }

    expect(array_column(($this->details)()['bots']['roles'], 'games', 'role'))->toBe(['scientist' => 2, 'dispatcher' => 1, 'medic' => 1]);
});

it('counts a match that was left early as played with its cures, and not as a win', function () {
    $game = $this->roomAt(['Anna', 'Bo'], [
        [Role::OperationsExpert, 'goteborg', ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']],
        [Role::Scientist, 'riga', []],
    ], cured: [Fever::Ember, Fever::Moss, Fever::Static], pieces: ['riga' => ['ember' => 1]]);
    $game->seats[1]->update(['user_id' => $this->player->id, 'guest_hash' => null]);
    app(LeaveMatch::class)->handle($game, $game->seats[1]);
    $this->playAsGuest('Anna');
    $this->act($game, 0, new FindCure(Fever::Glass, ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']));
    expect($game->refresh()->status)->toBe(GameStatus::Finished)
        ->and($game->seats[1]->left_early)->toBeTrue();

    $people = ($this->actingAs($this->player)->details)()['people'];

    expect($people['roles'])->toBe([['role' => 'scientist', 'games' => 1, 'wins' => 0]])
        ->and($people['difficulties'])->toBe([['difficulty' => 'standard', 'games' => 1, 'wins' => 0]])
        ->and(array_column($people['fevers'], 'cured', 'fever'))->toBe(['ember' => 1, 'glass' => 1, 'moss' => 1, 'static' => 1]);
});

it('keeps matches with people apart from matches with bots only', function () {
    $this->actingAs($this->player);
    ($this->win)();
    ($this->loss)()->seats[1]->update(['bot_level' => null, 'name' => 'Opponent Olle']);

    $details = ($this->details)();

    expect($details['bots']['outbreaks'])->toBe(2)
        ->and($details['bots']['difficulties'])->toBe([['difficulty' => 'standard', 'games' => 1, 'wins' => 1]])
        ->and($details['people']['outbreaks'])->toBe(5)
        ->and($details['people']['difficulties'])->toBe([['difficulty' => 'heroic', 'games' => 1, 'wins' => 0]]);
});

it('counts a match that a guest finished before making an account', function () {
    $this->playAsGuest();
    $game = ($this->win)();

    $this->actingAs($this->player)
        ->post(route('attach-games.store'), ['listed' => [$game->id], 'games' => [$game->id]])
        ->assertSessionHasNoErrors();

    expect(($this->details)()['bots']['roles'])->toBe([['role' => 'operations-expert', 'games' => 1, 'wins' => 1]]);
});

it('shows nothing of the game for a player who never played it', function () {
    $this->actingAs($this->player)->get(route('profile', ['game' => 'four-fevers']))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', [])
        ->where('selected', null)
        ->where('details', null)
        ->where('detailsFailed', false));
});

it('shows nothing of the game on a public profile to a viewer without beta access', function (?Closure $viewer) {
    $this->actingAs($this->player);
    ($this->win)();
    $this->player->forceFill(['profile_is_public' => true])->save();
    $viewer === null ? auth()->logout() : $this->actingAs($viewer());

    $this->get(route('players.show', ['handle' => 'Åsa', 'game' => 'four-fevers']))->assertOk()->assertInertia(fn ($page) => $page
        ->where('games', [])
        ->where('selected', null)
        ->where('details', null)
        ->where('detailsFailed', false));
})->with([
    'a guest' => [null],
    'a user' => [fn () => User::factory()->create()],
]);

it('gives a public profile no name of another player, and no ID of a match or a seat', function () {
    $this->actingAs($this->player);
    $game = ($this->win)();
    $game->seats[1]->update(['bot_level' => null, 'name' => 'Opponent Olle']);
    $this->player->forceFill(['profile_is_public' => true])->save();

    $details = $this->actingAs(User::factory()->betaTester()->create())
        ->get(route('players.show', ['handle' => 'Åsa']))->assertOk()->inertiaProps('details');

    expect(array_keys($details))->toBe(['people', 'bots'])
        ->and(json_encode($details, JSON_UNESCAPED_UNICODE))->not->toContain('Opponent Olle')->not->toContain($game->id);
    foreach ($details as $split) {
        expect(array_keys($split))->toBe(['fevers', 'outbreaks', 'difficulties', 'roles']);
    }
    expect(array_keys($details['people']['fevers'][0]))->toBe(['fever', 'cured', 'eradicated'])
        ->and(array_keys($details['people']['difficulties'][0]))->toBe(['difficulty', 'games', 'wins'])
        ->and($details['people']['roles'])->toBe([['role' => 'operations-expert', 'games' => 1, 'wins' => 1]]);
});

it('sums up a match that was saved by 1.12.0', function () {
    ($this->saved)();

    expect(($this->actingAs($this->player)->details)()['bots'])->toBe([
        'fevers' => array_map(fn (string $fever) => ['fever' => $fever, 'cured' => 0, 'eradicated' => 0], ['ember', 'glass', 'moss', 'static']),
        'outbreaks' => 0,
        'difficulties' => [['difficulty' => 'standard', 'games' => 1, 'wins' => 0]],
        'roles' => [['role' => 'medic', 'games' => 1, 'wins' => 0]],
    ]);
});

it('reads ten matches with as many queries as one', function () {
    $this->actingAs($this->player);
    $queries = function () {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $roles = ($this->details)()['bots']['roles'];

        return [$roles[0]['games'], count(DB::getQueryLog())];
    };
    ($this->saved)();
    [$games, $count] = $queries();
    expect($games)->toBe(1);

    for ($match = 2; $match <= 10; $match++) {
        ($this->saved)();
    }

    expect($queries())->toBe([10, $count]);
});
