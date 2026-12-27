<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Log;
use Illuminate\Testing\TestResponse;
use Laravel\Fortify\Features;
use Laravel\Passkeys\Contracts\PasskeyLoginResponse;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\CounterRules;
use Tests\Fixtures\Games\SharedResultGame;
use Tests\Fixtures\Games\ThrowingRulesGame;

beforeEach(function () {
    $this->freezeSecond();
    $this->player = User::factory()->create(['handle' => 'Åsa']);
});

/**
 * A game this browser played as a guest. Finished games get the results that playing would have stored.
 */
function guestGame(GameStatus $status, string $guest = 'me'): Game
{
    $game = Game::factory()->withBots(BotLevel::Easy)->create(['status' => $status]);
    $game->seats[0]->update(['guest_hash' => hash('sha256', hash('sha256', $guest)), 'name' => 'Anna']);

    if ($status === GameStatus::Finished) {
        $game->seats[0]->update(['score' => 42, 'placement' => 1, 'claimed_routes' => ['a'], 'finished_at' => now()]);
        $game->seats[1]->update(['score' => 30, 'placement' => 2]);
    }

    return $game;
}

function logIn(User $user): TestResponse
{
    return test()->post(route('login.store'), ['email' => $user->email, 'password' => 'password']);
}

it('offers the guest games of this browser after logging in, before the page that was asked for', function () {
    $finished = guestGame(GameStatus::Finished);
    $this->travel(1)->days();
    $playing = guestGame(GameStatus::Playing);
    $this->get(route('profile.edit'));

    logIn($this->player)->assertRedirect(route('attach-games.create'));

    $this->get(route('attach-games.create'))->assertOk()->assertInertia(fn ($page) => $page
        ->component('auth/attach-games')
        ->where('games', [
            ['id' => $playing->id, 'date' => $playing->created_at->format('j F Y'), 'name' => 'Anna', 'players' => 2, 'placement' => null, 'hasWon' => null, 'isFinished' => false],
            ['id' => $finished->id, 'date' => $finished->created_at->format('j F Y'), 'name' => 'Anna', 'players' => 2, 'placement' => 1, 'hasWon' => null, 'isFinished' => true],
        ]));
    $this->post(route('attach-games.store'), ['listed' => [$finished->id, $playing->id], 'games' => [$finished->id, $playing->id]])->assertRedirect(route('profile.edit'));
});

it('says won or lost instead of a place for a game whose team shares the result', function (int $placement, array $seat, GameStatus $status, ?bool $hasWon) {
    config(['games.manifests' => [DestinationGoteborg::class, SharedResultGame::class]]);
    $game = SharedResultGame::createFinished($placement);
    $game->update(['status' => $status]);
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me'), ...$seat]);
    logIn($this->player);

    $this->get(route('attach-games.create'))->assertInertia(fn ($page) => $page
        ->where('games.0.placement', null)
        ->where('games.0.hasWon', $hasWon));
})->with([
    'a win' => [1, [], GameStatus::Finished, true],
    'a loss' => [2, [], GameStatus::Finished, false],
    'a match in progress' => [1, ['placement' => null, 'finished_at' => null], GameStatus::Playing, null],
    'a match without a result' => [1, ['placement' => null, 'finished_at' => null], GameStatus::Finished, null],
    'a player who left a winning team' => [1, ['left_early' => true], GameStatus::Finished, null],
    'a player who left a losing team' => [2, ['left_early' => true], GameStatus::Finished, null],
]);

it('stores the same place for every seat of a shared result, and no score', function () {
    $game = SharedResultGame::createFinished(2);

    expect($game->seats()->get()->map->only(['placement', 'score'])->all())
        ->toBe(array_fill(0, 2, ['placement' => 2, 'score' => null]));
});

it('logs in as before when this browser has nothing to offer', function () {
    logIn($this->player)->assertRedirect(route('lobby'));

    $this->get(route('attach-games.create'))->assertRedirect(route('lobby'));
});

it('lets a guest who finished a game register and keep it with its results', function () {
    $game = guestGame(GameStatus::Finished);
    $results = $game->seats[0]->only(['score', 'placement', 'claimed_routes', 'finished_at']);

    $this->post(route('register.store'), [
        'name' => 'Test User', 'email' => 'new@example.com', 'password' => 'password', 'password_confirmation' => 'password',
        'handle' => 'Pär-1', 'avatar' => 'general/meeple',
    ])->assertRedirect(route('attach-games.create'));
    $this->post(route('attach-games.store'), ['games' => [$game->id]])->assertSessionHasNoErrors();

    $seat = $game->seats[0]->fresh();
    expect($seat->only(['user_id', 'guest_hash', 'name']))->toBe(['user_id' => User::query()->firstWhere('handle', 'Pär-1')->id, 'guest_hash' => null, 'name' => 'Pär-1'])
        ->and($seat->only(['score', 'placement', 'claimed_routes', 'finished_at']))->toEqual($results)
        ->and($game->fresh()->version)->toBe($game->version);
});

it('offers the games after the two-factor challenge', function () {
    $this->skipUnlessFortifyHas(Features::twoFactorAuthentication());
    guestGame(GameStatus::Finished);
    $user = User::factory()->withTwoFactor()->create();
    logIn($user)->assertRedirect(route('two-factor.login'));

    $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect(route('attach-games.create'));
});

it('goes on to the lobby after a passkey login when this browser has nothing to offer', function () {
    $request = Request::create('/passkeys/login', 'POST', server: ['HTTP_ACCEPT' => 'application/json']);
    $request->setLaravelSession(app('session.store'));
    $request->setUserResolver(fn () => $this->player);

    expect(app(PasskeyLoginResponse::class)->toResponse($request)->getData(true))->toBe(['redirect' => route('lobby')]);
});

it('offers the games after a passkey login', function () {
    guestGame(GameStatus::Finished);
    $request = Request::create('/passkeys/login', 'POST', server: ['HTTP_ACCEPT' => 'application/json'], cookies: ['guest' => hash('sha256', 'me')]);
    $request->setLaravelSession(app('session.store'));
    $request->setUserResolver(fn () => $this->player);

    expect(app(PasskeyLoginResponse::class)->toResponse($request)->getData(true))->toBe(['redirect' => route('attach-games.create')]);
});

it('lets an account without a handle choose one first, and then offers the games', function () {
    guestGame(GameStatus::Finished);
    $user = User::factory()->withoutHandle()->create();
    $this->get(route('profile.edit'));
    logIn($user)->assertRedirect(route('attach-games.create'));

    $this->get(route('attach-games.create'))->assertRedirect(route('handle.create'));
    $this->post(route('handle.store'), ['handle' => 'Berit', 'avatar' => 'general/die'])->assertRedirect(route('attach-games.create'));
    $this->get(route('attach-games.create'))->assertOk();
    $this->post(route('attach-games.store'), ['games' => []])->assertRedirect(route('profile.edit'));
});

it('never offers lobby seats or a game where the account already sits', function () {
    $this->createRoom(['me']);
    $shared = guestGame(GameStatus::Playing);
    $shared->seats[1]->update(['bot_level' => null, 'user_id' => $this->player->id]);

    logIn($this->player)->assertRedirect(route('lobby'));
});

it('raises the version of an unfinished game and tells the room, so the others see the handle', function () {
    $room = $this->startRoom(['Anna', 'Bo']);
    Event::fake([GameChanged::class]);
    $this->actAsGuest('Anna');
    logIn($this->player);

    $this->post(route('attach-games.store'), ['games' => [$room->id]])->assertSessionHasNoErrors();

    expect($room->seats()->where('user_id', $this->player->id)->value('name'))->toBe('Åsa')
        ->and($room->fresh()->version)->toBe($room->version + 1);
    Event::assertDispatched(GameChanged::class, fn ($event) => $event->version === $room->version + 1);
    $this->get(route('destination-goteborg.matches.show', $room))->assertOk();
});

it('goes on with a playing match of another game through its own rules', function () {
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class]]);
    $rules = app()->instance(CounterRules::class, new CounterRules);
    $game = CounterGame::createMatch(GameStatus::Playing);
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    logIn($this->player);

    $this->post(route('attach-games.store'), ['games' => [$game->id]])->assertSessionHasNoErrors()->assertInertiaFlashMissing('toast');

    expect($game->seats[0]->fresh()->user_id)->toBe($this->player->id)
        ->and($game->fresh()->version)->toBe(2)
        ->and($rules->calls)->toBe([['resumeAfterSeatTakeover', $game->id]]);
});

it('leaves the seats of a game that is not registered as they are, attaches the others, and attaches them once it is back', function () {
    Log::spy();
    $rules = app()->instance(CounterRules::class, new CounterRules);
    $healthy = guestGame(GameStatus::Finished);
    $unknown = [CounterGame::createMatch(GameStatus::Playing), CounterGame::createMatch(GameStatus::Finished)];
    foreach ($unknown as $game) {
        $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    }
    $chosen = [$healthy->id, $unknown[0]->id, $unknown[1]->id];
    logIn($this->player);

    $this->post(route('attach-games.store'), ['listed' => $chosen, 'games' => $chosen])
        ->assertInertiaFlash('toast', ['type' => 'warning', 'message' => '2 games could not be attached.']);

    expect($healthy->seats[0]->fresh()->user_id)->toBe($this->player->id)
        ->and(array_map(fn (Game $game) => $game->seats[0]->fresh()->only(['user_id', 'guest_hash', 'name']), $unknown))
        ->each->toBe(['user_id' => null, 'guest_hash' => $this->guestHash('me'), 'name' => 'Anna'])
        ->and($unknown[0]->fresh()->version)->toBe(1)
        ->and($rules->calls)->toBe([]);
    foreach ($unknown as $game) {
        Log::shouldHaveReceived('warning')->withArgs(fn (string $message, array $context) => $context === ['game_id' => $game->id, 'board_game_key' => CounterGame::KEY])->once();
    }

    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class]]);
    $this->post(route('attach-games.store'), ['games' => [$unknown[0]->id, $unknown[1]->id]])->assertSessionHasNoErrors();

    expect(array_map(fn (Game $game) => $game->seats[0]->fresh()->user_id, $unknown))->toBe([$this->player->id, $this->player->id])
        ->and($rules->calls)->toBe([['resumeAfterSeatTakeover', $unknown[0]->id]]);
});

it('leaves the seat of a game whose rules throw as it is, reports it, and attaches the others', function () {
    Exceptions::fake();
    config(['games.manifests' => [DestinationGoteborg::class, CounterGame::class, ThrowingRulesGame::class]]);
    $healthy = guestGame(GameStatus::Finished);
    $broken = CounterGame::createMatch(GameStatus::Playing, ['board_game_key' => 'configurable-game']);
    $broken->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    $chosen = [$broken->id, $healthy->id];
    logIn($this->player);

    $this->post(route('attach-games.store'), ['listed' => $chosen, 'games' => $chosen])
        ->assertInertiaFlash('toast', ['type' => 'warning', 'message' => 'One game could not be attached.']);

    expect($healthy->seats[0]->fresh()->user_id)->toBe($this->player->id)
        ->and($broken->seats[0]->fresh()->only(['user_id', 'guest_hash', 'name']))->toBe(['user_id' => null, 'guest_hash' => $this->guestHash('me'), 'name' => 'Anna']);
    Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The rules are not ready.');
});

it('does not offer declined games again until a new guest game appears, and then only that one', function () {
    $unticked = guestGame(GameStatus::Finished);
    $ticked = guestGame(GameStatus::Finished);
    logIn($this->player);
    $this->post(route('attach-games.store'), ['listed' => [$unticked->id, $ticked->id], 'games' => [$ticked->id]]);
    $this->post(route('logout'));

    logIn($this->player)->assertRedirect(route('lobby'));
    $this->post(route('logout'));

    $new = guestGame(GameStatus::Playing);
    logIn($this->player)->assertRedirect(route('attach-games.create'));
    $this->get(route('attach-games.create'))->assertInertia(fn ($page) => $page->has('games', 1)->where('games.0.id', $new->id));
    expect($unticked->seats[0]->fresh()->user_id)->toBeNull();
});

it('declines every game with None of these, for this account only', function () {
    $game = guestGame(GameStatus::Finished);
    logIn($this->player);
    $this->post(route('attach-games.store'), ['listed' => [$game->id]])->assertRedirect(route('lobby'));
    $this->post(route('logout'));

    logIn($this->player)->assertRedirect(route('lobby'));
    $this->post(route('logout'));
    logIn(User::factory()->create())->assertRedirect(route('attach-games.create'));
    expect($game->seats[0]->fresh()->guest_hash)->not->toBeNull();
});

it('declines only the games the page listed, so a game offered meanwhile is still offered', function () {
    $listed = guestGame(GameStatus::Finished);
    logIn($this->player);
    $meanwhile = guestGame(GameStatus::Playing);

    $this->post(route('attach-games.store'), ['listed' => [$listed->id, 'unknown']])->assertSessionHasNoErrors();

    $this->get(route('attach-games.create'))->assertInertia(fn ($page) => $page->has('games', 1)->where('games.0.id', $meanwhile->id));
});

it('does not fail when another request declined the same game meanwhile', function () {
    $game = guestGame(GameStatus::Finished);
    logIn($this->player);
    $racing = false;
    // The other request writes its decline right after this one read the offered seats, before this one writes.
    DB::listen(function ($query) use (&$racing, $game) {
        if (! $racing && preg_match('/^select \* from [`"]game_seats[`"].* [`"]declined_guest_seats[`"]/s', $query->sql)) {
            $racing = true;
            $this->player->declinedGuestSeats()->attach($game->seats[0]->id);
        }
    });

    $this->post(route('attach-games.store'), ['listed' => [$game->id]])->assertSessionHasNoErrors()->assertRedirect(route('lobby'));

    expect($racing)->toBeTrue()
        ->and($this->player->declinedGuestSeats()->count())->toBe(1);
});

it('skips a game that vanished or was refused meanwhile with a note', function () {
    $deleted = guestGame(GameStatus::Playing);
    $taken = guestGame(GameStatus::Playing);
    $kept = guestGame(GameStatus::Finished);
    logIn($this->player);
    $deleted->delete();
    $taken->seats[1]->update(['bot_level' => null, 'user_id' => $this->player->id]);

    $this->post(route('attach-games.store'), ['listed' => [$deleted->id, $taken->id, $kept->id], 'games' => [$deleted->id, $taken->id, $kept->id, 'unknown']])
        ->assertSessionHasNoErrors()
        ->assertRedirect(route('lobby'))
        ->assertInertiaFlash('toast', ['type' => 'warning', 'message' => '3 games could not be attached.']);

    expect($kept->seats[0]->fresh()->user_id)->toBe($this->player->id)
        ->and($taken->seats[0]->fresh()->user_id)->toBeNull();
});

it('replaces the guest token only when no guest seat is left under it', function () {
    $attached = guestGame(GameStatus::Finished);
    $unticked = guestGame(GameStatus::Finished);
    logIn($this->player);
    $this->post(route('attach-games.store'), ['games' => [$attached->id]])->assertCookie('guest', hash('sha256', 'me'));
    $this->post(route('logout'));

    logIn(User::factory()->create());

    $this->post(route('attach-games.store'), ['games' => [$unticked->id]])->assertCookieExpired('guest');
});

it('opens the seat of the account in a game where this browser also has a guest seat', function () {
    $game = Game::factory()->withBots(BotLevel::Easy)->create();
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    $game->seats[1]->update(['bot_level' => null, 'user_id' => $this->player->id]);

    expect($game->refresh()->seatOf($this->guestHash('me'), $this->player)->user_id)->toBe($this->player->id)
        ->and($game->seatOf($this->guestHash('me'), null)->guest_hash)->toBe($this->guestHash('me'));
});

it('does not let the guest seat stand in for a seat the account left', function () {
    $game = Game::factory()->withBots(BotLevel::Easy)->create();
    $game->seats[0]->update(['guest_hash' => $this->guestHash('me')]);
    $game->seats[1]->update(['bot_level' => null, 'user_id' => $this->player->id, 'left_at' => now(), 'held_by_bot' => true]);

    expect($game->refresh()->seatOf($this->guestHash('me'), $this->player))->toBeNull();
});

it('refuses a list that is not one of game IDs', function () {
    logIn($this->player);

    $this->post(route('attach-games.store'), ['games' => 'all'])->assertSessionHasErrors('games');
});

it('is only for players', function () {
    $this->get(route('attach-games.create'))->assertRedirect(route('login'));
    $this->post(route('attach-games.store'))->assertRedirect(route('login'));
});
