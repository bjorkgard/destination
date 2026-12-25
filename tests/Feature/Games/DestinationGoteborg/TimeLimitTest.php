<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\Jobs\EndTurnAtDeadline;
use App\Games\DestinationGoteborg\Jobs\LetBotAct;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\SeatView;
use App\Models\Game;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Sleep;
use Random\Randomizer;

const PEOPLE = ['Anna', 'Bo'];

/**
 * Get the position of the first action of a kind in the list of the guest who asks.
 */
function actionOfKind(object $test, Game $game, string $kind): int
{
    $actions = $test->getJson(route('destination-goteborg.matches.state.show', $game))->json('legalActions');

    return array_search($kind, array_column($actions, 'kind'), true);
}

beforeEach(function () {
    $this->travelTo(now()->startOfSecond());

    // Start a room and let everyone choose trips, so that the first turn begins.
    $this->startTurns = function (array $people = PEOPLE, array $bots = []): Game {
        $game = $this->startRoom($people, $bots);
        $this->keepStartingTrips($game, $people);

        return $game;
    };

    // Let Anna draw face-up cards until the turn of the only bot begins.
    $this->startBotTurn = function (): Game {
        $game = ($this->startTurns)(['Anna'], ['normal']);

        while (! MatchState::isBotsTurn($game)) {
            $this->sendAction($game, $game->version, 0)->assertOk();
            $game->refresh();
        }

        return $game;
    };

    // Let both turns of both people run out. The bots then hold both seats.
    $this->missTwoTurnsEach = function (Game $game): void {
        foreach (range(1, 4) as $ignored) {
            $this->letTimeRunOut($game);
        }
    };
});

describe('bots in a room', function () {
    it('lets a bot act once for each job, 1.5 seconds after the previous action', function () {
        $game = ($this->startBotTurn)();
        $version = $game->version;
        Sleep::fake();

        expect($this->runDueJobs())->toBe(0);
        $this->travel(1)->seconds();
        expect($this->runDueJobs())->toBe(1)
            ->and($game->refresh()->version)->toBe($version + 1)
            ->and($game->events()->where('version', $version + 1)->where('public->seat', 1)->count())->toBe(1);
        Sleep::assertSequence([Sleep::for(500)->milliseconds()]);
    });

    it('does nothing when the game has moved on from the version of the job', function () {
        $game = ($this->startBotTurn)();
        $version = $game->version;

        foreach ([$version - 1, $version, $version, $version + 1000] as $jobVersion) {
            $this->app->call([new LetBotAct($game->id, $jobVersion, now()), 'handle']);
        }

        expect($game->refresh()->version)->toBe($version + 1);
    });

    it('does nothing when the game has been deleted', function () {
        $game = ($this->startBotTurn)();
        $game->delete();
        $this->travel(2)->minutes();

        expect($this->runDueJobs())->toBeGreaterThan(0);
        $this->assertDatabaseEmpty('games');
    });
});

describe('deadlines', function () {
    it('gives 90 seconds for the starting trips together and for each turn of a person', function () {
        $game = $this->startRoom(PEOPLE, ['easy']);
        $startDeadline = now()->addSeconds(90);
        expect($game->deadline_at)->toEqual($startDeadline);

        $this->travel(20)->seconds();
        $this->actAsGuest('Bo')->sendAction($game, $game->version, 0)
            ->assertJsonPath('deadline', $startDeadline->toJSON())
            ->assertJsonPath('serverTime', now()->toJSON());
        $this->actAsGuest('Anna')->sendAction($game, $game->version, 0)->assertOk();
        $this->letBotsPlay($game);

        expect($game->deadline_at)->toEqual(now()->addSeconds(90));
    });

    it('has none while a bot is to act and none against bots only', function () {
        $game = ($this->startBotTurn)();
        $this->actAsGuest('Anna')->getJson(route('destination-goteborg.matches.state.show', $game))->assertJsonPath('deadline', null);
        Queue::fake();

        $this->post(route('destination-goteborg.play.store'), ['bots' => ['easy']]);
        $solo = Game::query()->whereNull('code')->sole();
        $response = $this->sendAction($solo, $solo->version, 0)->assertOk();

        $response->assertJsonPath('deadline', null)->assertJsonPath('isRoom', false)->assertJsonPath('view.activeSeat', 0);
        Queue::assertNothingPushed();
    });

    it('is not cancelled by drawing a first card', function () {
        $game = ($this->startTurns)();
        $deadline = $game->deadline_at;
        $seat = MatchState::of($game)->activeSeat;
        $this->actAsGuest($this->personToAct($game));
        $this->travel(60)->seconds();

        $this->sendAction($game, $game->version, actionOfKind($this, $game, 'draw_blind'))
            ->assertOk()
            ->assertJsonPath('deadline', $deadline->toJSON())
            ->assertJsonPath('view.phase', 'choose_second_card');
        $this->letTimeRunOut($game);

        expect(MatchState::of($game)->activeSeat)->toBe(1 - $seat)
            ->and(MatchState::of($game)->seats[$seat]->cards)->toHaveCount(6)
            ->and($game->seats[$seat]->missed_turns)->toBe(1);
    });

    it('allows one second more than the page shows', function () {
        $game = ($this->startTurns)();
        $version = $game->version;

        $this->travelTo($game->deadline_at);
        $this->runDueJobs();
        expect($game->refresh()->version)->toBe($version);

        $this->travel(1)->seconds();
        $this->runDueJobs();
        expect($game->refresh()->version)->toBe($version + 1);
    });

    it('does nothing when the turn with that deadline is over', function () {
        $game = ($this->startTurns)();
        $old = $game->deadline_at;
        $this->travel(5)->seconds();
        $this->letTimeRunOut($game);
        $version = $game->version;

        $this->app->call([new EndTurnAtDeadline($game->id, $old), 'handle']);

        expect($game->refresh()->version)->toBe($version);
    });
});

describe('when time runs out', function () {
    it('keeps the first two trips offered for those who have not chosen', function () {
        $game = $this->startRoom(['Anna', 'Bo', 'Cia']);
        $offers = array_column(MatchState::of($game)->seats, 'offeredTrips');
        $this->actAsGuest('Bo')->sendAction($game, $game->version, 3)->assertOk();

        $this->letTimeRunOut($game);

        $kept = array_column(MatchState::of($game)->seats, 'trips');
        expect(MatchState::of($game)->phase)->toBe(Phase::ChooseAction)
            ->and($kept[0])->toEqualCanonicalizing(array_slice($offers[0], 0, 2))
            ->and($kept[1])->toEqualCanonicalizing($offers[1])
            ->and($kept[2])->toEqualCanonicalizing(array_slice($offers[2], 0, 2))
            ->and($game->seats->pluck('missed_turns')->all())->toBe([0, 0, 0])
            ->and($game->deadline_at)->toEqual(now()->addSeconds(90));
    });

    it('plays a whole turn for a person who has not acted', function () {
        $game = ($this->startTurns)();
        $seat = MatchState::of($game)->activeSeat;
        $version = $game->version;

        $this->letTimeRunOut($game);

        expect($game->version)->toBe($version + 1)
            ->and(MatchState::of($game)->activeSeat)->toBe(1 - $seat)
            ->and($game->events()->where('version', $game->version)->where('public->seat', $seat)->exists())->toBeTrue()
            ->and($game->seats[$seat]->missed_turns)->toBe(1)
            ->and($game->seats[$seat]->held_by_bot)->toBeFalse();
    });

    it('keeps the cheapest of the trips that a person drew', function () {
        $game = ($this->startTurns)();
        $seat = MatchState::of($game)->activeSeat;
        $this->actAsGuest($this->personToAct($game));
        $this->sendAction($game, $game->version, actionOfKind($this, $game, 'draw_trips'))->assertOk();
        // Without routes, t14 takes the fewest cars. A Normal bot would keep t36 as well.
        MatchState::put($game->refresh(), MatchState::of($game)->withSeat($seat, trips: [], offeredTrips: ['t34', 't14', 't36']));
        $game->save();

        $this->letTimeRunOut($game);

        expect(MatchState::of($game)->seats[$seat]->trips)->toBe(['t14'])
            ->and(MatchState::of($game)->activeSeat)->toBe(1 - $seat);
    });
});

describe('missed turns', function () {
    it('gives the seat to a bot after two in a row', function () {
        $game = ($this->startTurns)();

        ($this->missTwoTurnsEach)($game);

        expect($game->seats->pluck('held_by_bot')->all())->toBe([true, true])
            ->and(MatchState::isBotsTurn($game))->toBeTrue()
            ->and($game->botLevels())->toBe([0 => BotLevel::Normal, 1 => BotLevel::Normal]);
        $this->actAsGuest('Anna')->getJson(route('destination-goteborg.matches.state.show', $game))
            ->assertJsonPath('missedTurns', 2)
            ->assertJsonPath('seats.0', ['name' => 'You', 'avatar' => null, 'botLevel' => null, 'heldByBot' => true, 'left' => false])
            ->assertJsonPath('legalActions', []);
    });

    it('starts counting again after a move', function () {
        $game = ($this->startTurns)();
        $seat = MatchState::of($game)->activeSeat;
        $person = $this->personToAct($game);
        $this->letTimeRunOut($game);
        $this->letTimeRunOut($game);
        expect(MatchState::of($game)->activeSeat)->toBe($seat);

        $this->actAsGuest($person)->getJson(route('destination-goteborg.matches.state.show', $game))->assertJsonPath('missedTurns', 1);
        $this->sendAction($game, $game->version, actionOfKind($this, $game, 'draw_blind'))->assertJsonPath('missedTurns', 0);
        $this->letTimeRunOut($game);

        expect($game->seats[$seat])
            ->missed_turns->toBe(1)
            ->held_by_bot->toBeFalse();
    });
});

describe('taking a seat back', function () {
    it('lets a bot finish the turn and the person play the next one', function () {
        $game = ($this->startTurns)();
        ($this->missTwoTurnsEach)($game);
        $seat = MatchState::of($game)->activeSeat;
        $version = $game->version;
        $this->actAsGuest($this->personToAct($game));

        $this->postJson(route('destination-goteborg.matches.seat.store', $game))
            ->assertOk()
            ->assertJsonPath('version', $version + 1)
            ->assertJsonPath("seats.{$seat}.heldByBot", false)
            ->assertJsonPath('missedTurns', 0)
            ->assertJsonPath('view.activeSeat', $seat)
            ->assertJsonPath('deadline', null)
            ->assertJsonPath('legalActions', []);
        $this->sendAction($game, $version + 1, 0)->assertUnprocessable();

        $this->letBotsPlay($game);
        expect(MatchState::of($game)->activeSeat)->toBe($seat)
            ->and($game->deadline_at)->toEqual(now()->addSeconds(90));
        $this->sendAction($game, $game->version, 0)->assertOk();
    });

    it('lets a Normal bot finish the turn', function () {
        $game = ($this->startTurns)();
        ($this->missTwoTurnsEach)($game);
        $seat = MatchState::of($game)->activeSeat;
        $this->actAsGuest($this->personToAct($game))->postJson(route('destination-goteborg.matches.seat.store', $game))->assertOk();
        $this->app->bind(EasyBot::class, fn () => throw new LogicException('An Easy bot played for a person.'));

        $this->letBotsPlay($game);

        expect(MatchState::of($game)->activeSeat)->toBe($seat);
    });

    it('changes nothing for a person who has their seat', function () {
        $game = ($this->startTurns)();
        $before = $game->getAttributes();
        $this->travel(1)->seconds();

        $this->actAsGuest('Bo')->postJson(route('destination-goteborg.matches.seat.store', $game))->assertOk();

        expect($game->refresh()->getAttributes())->toBe($before);
    });

    it('returns 404 after leaving', function () {
        $game = ($this->startTurns)();
        $this->actAsGuest('Anna')->delete(route('destination-goteborg.matches.seat.destroy', $game));

        $this->postJson(route('destination-goteborg.matches.seat.store', $game))->assertNotFound();

        expect($game->refresh()->seats[0]->held_by_bot)->toBeTrue()
            ->and($game->botLevels())->toBe([0 => BotLevel::Normal]);
    });
});

describe('the sweep', function () {
    it('plays a turn that is more than 15 seconds overdue', function () {
        $game = ($this->startTurns)();
        $version = $game->version;

        $this->travelTo($game->deadline_at->addSeconds(14));
        $this->artisan('game:play-overdue')->assertSuccessful();
        expect($game->refresh()->version)->toBe($version);

        $this->travel(1)->seconds();
        $this->artisan('game:play-overdue')->assertSuccessful();
        expect($game->refresh()->version)->toBe($version + 1);
    });

    it('plays the whole turn of a bot that has not acted for 15 seconds', function () {
        $game = ($this->startBotTurn)();

        $this->travel(14)->seconds();
        $this->artisan('game:play-overdue');
        expect(MatchState::isBotsTurn($game->refresh()))->toBeTrue();

        $this->travel(1)->seconds();
        $this->artisan('game:play-overdue');
        expect(MatchState::isBotsTurn($game->refresh()))->toBeFalse();
    });

    it('brings a game to its end when every job is lost', function () {
        Queue::fake();
        $game = $this->startRoom(PEOPLE, ['easy']);

        for ($minute = 0; $minute < 1000 && $game->status !== GameStatus::Finished; $minute++) {
            $this->travel(1)->minutes();
            $this->artisan('game:play-overdue')->assertSuccessful();
            $game->refresh();
        }

        expect(MatchState::of($game)->phase)->toBe(Phase::Finished)
            ->and($game->deadline_at)->toBeNull();
    });

    it('goes on with the next game when one fails', function () {
        Exceptions::fake();
        $games = [($this->startTurns)(), ($this->startTurns)(['Cia', 'Dan'])];
        $versions = array_column($games, 'version');
        $calls = 0;
        $normal = $this->app->make(NormalBot::class);
        $this->app->bind(NormalBot::class, function () use (&$calls, $normal) {
            return $calls++ > 0 ? $normal : new class implements Bot
            {
                public function choose(SeatView $view, array $legalActions, Randomizer $random): Action
                {
                    throw new RuntimeException('The bot failed.');
                }
            };
        });
        $this->travel(2)->minutes();

        $this->artisan('game:play-overdue')->expectsOutputToContain('1 skipped: ')->assertFailed();

        Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The bot failed.');
        expect(array_sum(array_map(fn (Game $game) => $game->refresh()->version, $games)))->toBe(array_sum($versions) + 1);
    });

    it('leaves games against bots only alone', function () {
        $game = $this->startGame('easy');
        $this->travel(1)->days();

        $this->artisan('game:play-overdue')->assertSuccessful();

        expect($game->refresh()->version)->toBe(1);
    });

    it('is scheduled every minute', function () {
        $this->artisan('schedule:list')->expectsOutputToContain('game:play-overdue')->assertSuccessful();
    });
});
