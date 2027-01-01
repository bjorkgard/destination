<?php

use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\ChangePause;
use App\Games\FourFevers\Actions\LeaveMatch;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Clock;
use App\Games\FourFevers\FourFeversRules;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Jobs\EndTimeAtDeadline;
use App\Games\FourFevers\Jobs\LetBotAct;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\Waiting;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Sleep;

beforeEach(function () {
    $this->freezeSecond();
    $this->useCautiousBots();

    // Anna has the turn beside Bo, and can give him her card.
    $this->pair = fn (int $bots = 0, mixed ...$changes): Game => $this->roomAt(['Anna', 'Bo'], [
        [Role::OperationsExpert, 'goteborg', ['goteborg']],
        [Role::Scientist, 'goteborg', []],
        ...array_fill(0, $bots, [Role::Medic, 'riga', []]),
    ], ...$changes);
    $this->botTurn = fn (): Game => ($this->pair)(1, activeSeat: 2);
    $this->eventTypes = fn (Game $game, int $version): array => $game->events()->where('version', '>', $version)->orderBy('sequence')->pluck('type')->all();
    $this->run = fn (object $job): mixed => $this->app->call([$job, 'handle']);
});

it('gives a person 3 minutes for a turn, and the match is stored with the end of it', function () {
    $game = ($this->pair)();

    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180])
        ->and($game->deadline_at)->toEqual(now()->addSeconds(180));

    $this->travel(40)->seconds();
    $this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'));
    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 140]);
    $this->assertDatabaseCount('jobs', 1);
});

it('reads back who waits, who a bot plays for and the clock of a room, with the end of it as the deadline', function () {
    $game = ($this->pair)();
    $match = MatchState::of($game)->with(
        waits: [2],
        passes: [0],
        silent: [3],
        botTurn: 1,
        pauseVersion: 7,
        forecastDraft: ['riga', 'porto'],
        clock: new Clock(new Waiting(WaitingKind::Event, 2), 130, now()->addSeconds(30)),
    );

    $match->put($game);
    $game->save();

    expect(MatchState::of($game->fresh()))->toEqual($match)
        ->and($game->fresh()->deadline_at)->toEqual(now()->addSeconds(30));
});

it('has neither a clock nor a job in a solo match, and stores nothing about them', function () {
    Queue::fake();
    $game = $this->playAsGuest()->matchAt([[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]]);

    $this->choose($game, ['kind' => 'pass'])->assertOk();

    Queue::assertNothingPushed();
    expect($game->refresh()->deadline_at)->toBeNull()
        ->and(array_keys($game->state))->toEqualCanonicalizing(['position', 'declined', 'earlier']);
});

it('stops the clock of the turn in the database while a teammate answers', function () {
    $game = ($this->pair)();
    $this->travel(50)->seconds();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    expect($this->waitingOf($game))->toBe([WaitingKind::Answer, 1, 60]);

    $this->travel(40)->seconds();
    $this->act($game, 1, new Answer(false));

    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 130]);
});

it('lets a bot make one step for each job, 1.5 seconds after the one before', function () {
    $game = ($this->botTurn)();
    $version = $game->version;
    Sleep::fake();
    expect($game->deadline_at)->toBeNull()
        ->and($this->runDueJobs())->toBe(0);

    $this->travel(1)->seconds();

    expect($this->runDueJobs())->toBe(1)
        ->and(($this->eventTypes)($game, $version))->toBe(['passed'])
        ->and($game->refresh()->version)->toBe($version + 1);
    Sleep::assertSequence([Sleep::for(500)->milliseconds()]);
});

it('lets a bot in a room wait for the chain of outbreaks that the page shows', function (int $outbreaks, int $milliseconds) {
    $game = ($this->botTurn)();
    $chain = array_map(fn (int $number) => new GameEvent('outbreak', [
        'cityId' => 'riga', 'fever' => 'glass', 'number' => $number, 'infected' => [], 'waiting' => [], 'protected' => [],
    ]), $outbreaks > 0 ? range(1, $outbreaks) : []);
    Queue::fake();

    app(SaveMatch::class)->handle($game, MatchState::of($game)->with(events: [new GameEvent('spread_started', ['cards' => 2]), ...$chain]));

    Queue::assertPushed(LetBotAct::class, fn (LetBotAct $job) => now()->diffInMilliseconds($job->actAt) === (float) $milliseconds);
})->with([
    'without an outbreak' => [0, 1500],
    'with three' => [3, 4200],
    'with seven, which is the most that a chain takes' => [7, 6000],
]);

it('counts a chain of outbreaks with the same times as the page', function (string $here, string $onPage) {
    preg_match("/const {$onPage} = ([\\d_]+);/", projectFile('resources/js/games/four-fevers/lib/chain.ts'), $time);

    expect((new ReflectionClassConstant(SaveMatch::class, $here))->getValue())
        ->toBe((int) str_replace('_', '', $time[1] ?? ''));
})->with([
    'one outbreak' => ['OUTBREAK_MILLISECONDS', 'OUTBREAK_TIME'],
    'all of one answer' => ['LONGEST_CHAIN_MILLISECONDS', 'LONGEST_CHAIN'],
]);

it('lets the job of a bot that runs twice, or for another version, change the match once', function () {
    $game = ($this->botTurn)();
    $version = $game->version;

    foreach ([$version - 1, $version, $version, $version + 1000] as $jobVersion) {
        ($this->run)(new LetBotAct($game->id, $jobVersion, now()));
    }

    expect($game->refresh()->version)->toBe($version + 1)
        ->and(($this->eventTypes)($game, $version))->toBe(['passed']);
});

it('lets the job of a deadline that runs twice, or for another deadline, change the match once', function () {
    $game = ($this->pair)();
    $version = $game->version;
    $deadline = $game->deadline_at;

    foreach ([$deadline->subSecond(), $deadline->addSecond()] as $other) {
        ($this->run)(new EndTimeAtDeadline($game->id, $other));
    }
    expect($game->refresh()->version)->toBe($version);

    $this->travelTo($deadline->addSecond());
    ($this->run)(new EndTimeAtDeadline($game->id, $deadline));
    ($this->run)(new EndTimeAtDeadline($game->id, $deadline));

    expect($game->refresh()->version)->toBe($version + 1)
        ->and($game->seats[0]->missed_turns)->toBe(1);
});

it('does nothing for a match that has been deleted', function () {
    $games = [($this->pair)(), ($this->botTurn)()];
    Game::query()->delete();

    $this->travel(10)->minutes();

    expect($this->runDueJobs())->toBeGreaterThan(0);
    $this->assertDatabaseEmpty('games');
});

it('counts a move up to one second after the time that shows', function () {
    $game = ($this->pair)();
    $version = $game->version;
    $this->travelTo($game->deadline_at);
    $this->runDueJobs();
    expect($game->refresh()->version)->toBe($version);

    $this->travel(1)->seconds();
    expect($this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki')))->not->toBeNull()
        ->and($game->version)->toBe($version + 1);
});

it('refuses a late yes with the right version before any job has run, spends nothing, and carries out the time once', function () {
    $game = ($this->pair)();
    $this->travel(30)->seconds();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $version = $game->version;
    $deadline = $game->deadline_at;

    $this->travelTo($deadline->addSeconds(2));
    expect($this->act($game, 1, new Answer(true)))->toBeNull();

    $position = MatchState::of($game)->position;
    expect($position->seats[0]->cards)->toBe(['goteborg'])
        ->and($position->actionsLeft)->toBe(4)
        ->and($position->question)->toBeNull()
        ->and($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 150]);

    $this->runDueJobs();
    $this->artisan('game:play-overdue')->assertSuccessful();
    ($this->run)(new EndTimeAtDeadline($game->id, $deadline));

    expect($game->refresh()->version)->toBe($version + 1)
        ->and(($this->eventTypes)($game, $version))->toBe(['share_refused']);
});

it('carries out a time that is up before a person leaves, so no answer in time stays a no', function () {
    $game = ($this->pair)();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $version = $game->version;

    $this->travelTo($game->deadline_at->addSeconds(2));
    app(LeaveMatch::class)->handle($game, $game->seats[1]);

    expect(MatchState::of($game->refresh())->position->seats[0]->cards)->toBe(['goteborg'])
        ->and(($this->eventTypes)($game, $version))->toBe(['share_refused'])
        ->and($game->seats[1]->held_by_bot)->toBeTrue();
});

it('lets the bot go on when "Wait" runs out in its turn', function () {
    $game = $this->roomAt(['Anna'], [[Role::Scientist, 'goteborg', ['one-quiet-night']], [Role::Medic, 'goteborg', []]], activeSeat: 1);
    app(ChangePause::class)->handle($game, $game->seats[0], $game->version, true);
    $game->refresh();
    expect($this->waitingOf($game))->toBe([WaitingKind::Event, 0, 30]);

    $this->letTimeRunOut($game);

    expect($this->waitingOf($game))->toBe([WaitingKind::Bot, 1, null])
        ->and(MatchState::of($game)->waits)->toBe([]);
});

it('broadcasts every change of a room, and queues its jobs after the change is stored', function () {
    $game = ($this->pair)(1);
    $started = $game->version;
    Event::fake([GameChanged::class]);
    Queue::fake();

    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $this->act($game, 1, new Answer(false));
    $this->act($game, 0, new Pass);
    $this->travelTo($game->deadline_at->addSecond());
    ($this->run)(new EndTimeAtDeadline($game->id, $game->deadline_at));

    expect(Event::dispatched(GameChanged::class)->map(fn (array $arguments) => $arguments[0]->version)->all())->toBe(range($started + 1, $started + 4));
    Queue::assertPushed(LetBotAct::class, fn (LetBotAct $job) => $job->afterCommit === true && $job->version === $started + 4);
    Queue::assertPushed(EndTimeAtDeadline::class, fn (EndTimeAtDeadline $job) => $job->afterCommit === true);
});

it('shows the others a new name in a room as a new version, and keeps the clock', function () {
    $rules = app(FourFeversRules::class);
    $game = ($this->pair)();
    $solo = $this->playAsGuest()->startMatch();
    [$version, $deadline, $soloVersion] = [$game->version, $game->deadline_at, $solo->version];

    $this->travel(10)->seconds();
    $rules->resumeAfterSeatTakeover($game);
    $rules->resumeAfterSeatTakeover($solo);

    expect($game->refresh())->version->toBe($version + 1)->deadline_at->toEqual($deadline)
        ->and($solo->refresh()->version)->toBe($soloVersion);
});

describe('the sweep', function () {
    it('ends a time that is more than 15 seconds over', function () {
        $game = ($this->pair)();
        $version = $game->version;

        $this->travelTo($game->deadline_at->addSeconds(14));
        $this->artisan('game:play-overdue')->assertSuccessful();
        expect($game->refresh()->version)->toBe($version);

        $this->travel(1)->seconds();
        $this->artisan('game:play-overdue')->assertSuccessful();
        expect($game->refresh()->version)->toBe($version + 1);
    });

    it('lets the bots play on up to the next stop', function () {
        $game = ($this->pair)(1, activeSeat: 2, playerDeck: ['cebu', 'perth', 'hanoi', 'busan'], infectionDeck: ['havana', 'denver', 'salvador', 'manaus']);
        $version = $game->version;

        $this->travel(15)->seconds();
        $this->artisan('game:play-overdue')->assertSuccessful();

        expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180])
            ->and($game->version)->toBe($version + 1)
            ->and(($this->eventTypes)($game, $version))->toBe(['passed', 'cards_drawn', 'spread_started', 'city_infected', 'city_infected', 'turn_started']);
    });

    it('stops where a person can press "Wait"', function () {
        $game = $this->roomAt(['Anna'], [[Role::Scientist, 'goteborg', ['one-quiet-night']], [Role::Medic, 'goteborg', []]], activeSeat: 1);
        expect($this->waitingOf($game))->toBe([WaitingKind::Pause, null, 20]);

        $this->letTimeRunOut($game);
        $this->travel(15)->seconds();
        $this->artisan('game:play-overdue')->assertSuccessful();

        // Nobody answered at the first pause of the turn, so the bot does not stop again until the turn of Anna.
        expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180]);
    });

    it('brings a match to its end when every job is lost', function () {
        Queue::fake();
        $game = $this->startRoom(['Anna', 'Bo'], 1);

        for ($minute = 0; $minute < 1000 && $game->status !== GameStatus::Finished; $minute++) {
            $this->travel(1)->minutes();
            $this->artisan('game:play-overdue')->assertSuccessful();
            $game->refresh();
        }

        expect(MatchState::of($game)->position->isOver())->toBeTrue()
            ->and($game->deadline_at)->toBeNull()
            ->and($game->seats->pluck('placement')->all())->toBe([2, 2, 2]);
    });

    it('leaves a solo match alone', function () {
        $game = $this->playAsGuest()->startMatch();
        $version = $game->version;
        $this->travel(1)->days();

        $this->artisan('game:play-overdue')->assertSuccessful();

        expect($game->refresh()->version)->toBe($version);
    });
});

it('keeps the phase and the actions of a turn that the time ended after the draw', function () {
    $game = ($this->pair)(0, phase: Phase::Spread, actionsLeft: 0);

    $this->letTimeRunOut($game);

    expect(MatchState::of($game)->position->phase)->toBe(Phase::Spread)
        ->and(MatchState::of($game)->position->actionsLeft)->toBe(0)
        ->and($this->waitingOf($game))->toBe([WaitingKind::Bot, 0, null]);
});
