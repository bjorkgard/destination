<?php

use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\LeaveMatch;
use App\Games\FourFevers\Actions\TakeBackSeat;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Models\User;

beforeEach(function () {
    $this->freezeSecond();
    $this->artisan('games:sync')->assertSuccessful();
    $this->actingAs(User::factory()->betaTester()->create(['handle' => 'Åsa']));

    // One move from a win: the fourth cure.
    $this->win = function () {
        $game = $this->matchAt([
            [Role::OperationsExpert, 'goteborg', ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']],
            [Role::Scientist, 'riga', []],
            [Role::Dispatcher, 'riga', []],
        ], cured: [Fever::Ember, Fever::Moss, Fever::Static]);
        $this->choose($game, ['kind' => 'find_cure', 'fever' => 'glass'])->assertOk()
            ->assertJsonPath('status', 'finished')
            ->assertJsonPath('loss', null)
            ->assertJsonPath('legalActions', []);

        return $game->refresh();
    };
    // One move from a loss: too few cards to draw.
    $this->loss = function () {
        $game = $this->matchAt([
            [Role::OperationsExpert, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Draw, playerDeck: ['cebu']);
        $this->choose($game, ['kind' => 'go_on'])->assertOk()
            ->assertJsonPath('status', 'finished')
            ->assertJsonPath('loss', 'player-cards')
            ->assertJsonPath('legalActions', []);

        return $game->refresh();
    };
});

it('gives every seat the result of the team, and no score', function (string $result, int $seats, int $placement) {
    $game = ($this->{$result})();

    expect($game->status)->toBe(GameStatus::Finished)
        ->and($game->seats)->toHaveCount($seats);
    foreach ($game->seats as $seat) {
        expect($seat->placement)->toBe($placement)
            ->and($seat->score)->toBeNull()
            ->and($seat->left_early)->toBeFalse()
            ->and($seat->finished_at->equalTo($game->updated_at))->toBeTrue();
    }
})->with([
    'a win' => ['win', 3, 1],
    'a loss' => ['loss', 2, 2],
]);

it('counts the win, and not the loss, in the profile and the lobby', function () {
    ($this->win)();
    ($this->loss)();

    $this->get(route('profile'))->assertInertia(fn ($page) => $page
        ->where('statistics.bots.games', 2)
        ->where('statistics.bots.wins', 1)
        ->where('points.bots', null));
    $this->get(route('lobby'))->assertInertia(fn ($page) => $page->where('statistics.bots', ['games' => 2, 'wins' => 1]));
});

it('stores the same results again when game:clean finds a finished match without any', function () {
    $game = ($this->win)();
    $results = $game->seats->toArray();
    $game->seats()->update(['placement' => null, 'finished_at' => null]);

    $this->travel(1)->hours();
    $this->artisan('game:clean')->assertSuccessful();

    expect($game->fresh()->seats->toArray())->toBe($results);
});

it('counts a team win for the one who took the seat back, and not for the one whose seat a bot still holds', function () {
    [$away, $back] = User::factory()->betaTester()->count(2)->create()->all();
    $game = $this->roomAt(['Anna', 'Bo', 'Cia'], [
        [Role::OperationsExpert, 'goteborg', ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']],
        [Role::Scientist, 'riga', []],
        [Role::Dispatcher, 'riga', []],
    ], cured: [Fever::Ember, Fever::Moss, Fever::Static]);

    foreach ([1 => $away, 2 => $back] as $seat => $user) {
        $game->seats[$seat]->update(['user_id' => $user->id, 'guest_hash' => null]);
        app(LeaveMatch::class)->handle($game, $game->seats[$seat]);
    }

    app(TakeBackSeat::class)->handle($game, $game->seats[2]);
    $this->act($game, 0, new FindCure(Fever::Glass, ['athens', 'bucharest', 'dublin', 'helsinki', 'krakow']));

    expect($game->refresh()->status)->toBe(GameStatus::Finished)
        ->and($game->seats->pluck('placement')->all())->toBe([1, 1, 1])
        ->and($game->seats->pluck('left_early')->all())->toBe([false, true, false]);

    foreach ([[$away, 0], [$back, 1]] as [$user, $wins]) {
        $this->actingAs($user)->get(route('profile'))->assertInertia(fn ($page) => $page
            ->where('statistics.people.games', 1)
            ->where('statistics.people.wins', $wins));
    }
});
