<?php

use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\Pass;
use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Scoring\LongestRoute;
use App\Games\DestinationGoteborg\Scoring\SeatResult;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\Simulation\BalanceTable;
use App\Games\DestinationGoteborg\Simulation\SimulatedGame;
use App\Games\DestinationGoteborg\Simulation\SimulationReport;
use App\Games\DestinationGoteborg\Simulation\Simulator;
use Illuminate\Console\Command;
use Random\Randomizer;
use Tests\Unit\Games\DestinationGoteborg\GameFixture;

function goteborgSimulator(): Simulator
{
    return new Simulator(GameMap::fromFile(resource_path('maps/goteborg.json')));
}

/**
 * A bot that passes when it may not.
 */
function cheatingBot(): Bot
{
    return new class implements Bot
    {
        public function choose(SeatView $view, array $legalActions, Randomizer $random): Action
        {
            return new Pass;
        }
    };
}

/**
 * @param  list<string>  $completed
 * @param  list<string>  $missed
 */
function seatResult(int $seat, int $score, int $placement, array $completed = [], array $missed = []): SeatResult
{
    return new SeatResult($seat, $score, $placement, $completed, $missed, LongestRoute::for([]), [], []);
}

/**
 * Games with two seats. The first seat is Normal and has every trip.
 *
 * @param  list<int>  $turns
 */
function fixedReport(int $games = 1, int $wins = 0, array $turns = [20, 20], int $completed = 0, int $missed = 0, int $passed = 0): SimulationReport
{
    return new SimulationReport(array_map(fn (int $number) => new SimulatedGame(
        "fixed:{$number}",
        [NormalBot::class, EasyBot::class],
        [0, 1],
        $turns,
        [
            seatResult(0, 50, $number <= $wins ? 1 : 2, array_fill(0, $completed, 't01'), array_fill(0, $missed, 't01')),
            seatResult(1, 50, $number <= $wins ? 2 : 1),
        ],
        endedByPassing: $number <= $passed,
    ), range(1, $games)));
}

it('finishes 10 games per seat count without an illegal action or stuck game', function (int $seats) {
    $report = goteborgSimulator()->run(10, $seats, array_fill(0, $seats, new NormalBot), 'forty games');

    expect($report->failures)->toBe([])
        ->and($report->games)->toHaveCount(10);
})->with([2, 3, 4, 5]);

it('gives the same report for the same seed only', function () {
    $bots = [new NormalBot, new EasyBot, new EasyBot];

    $report = goteborgSimulator()->run(3, 3, $bots, 'alpha');

    expect(goteborgSimulator()->run(3, 3, $bots, 'alpha'))->toEqual($report)
        ->and(goteborgSimulator()->run(3, 3, $bots, 'beta'))->not->toEqual($report);
});

it('moves the bots one seat for each game', function () {
    $report = goteborgSimulator()->run(3, 2, [new NormalBot, new EasyBot], 'alternate');

    expect(array_column($report->games, 'bots'))->toBe([
        [NormalBot::class, EasyBot::class],
        [EasyBot::class, NormalBot::class],
        [NormalBot::class, EasyBot::class],
    ]);
});

it('reports the seed of every game with an illegal action', function () {
    $report = goteborgSimulator()->run(2, 2, [cheatingBot(), cheatingBot()], 'cheat');

    expect($report->games)->toBe([])
        ->and($report->failures)->toHaveCount(2)
        ->and($report->failures['cheat:1'])->toContain('not legal');
});

it('reports the seed of a game that passes the action limit as stuck', function () {
    $simulator = new Simulator(GameFixture::miniMap(), actionLimit: 5);

    $report = $simulator->run(1, 2, [new NormalBot, new NormalBot], 'stuck');

    expect($report->games)->toBe([])
        ->and($report->failures)->toBe(['stuck:1' => 'Stuck after 5 actions.']);
});

it('recognises a game that ends by passing', function () {
    // The mini map has too few routes to use up the cars, so its games end when nobody can act.
    $mini = new Simulator(GameFixture::miniMap())->run(1, 2, [new NormalBot, new NormalBot], 'pass');
    $goteborg = goteborgSimulator()->run(1, 2, [new NormalBot, new NormalBot], 'pass');

    expect($mini->passedRate())->toBe(100.0)
        ->and($goteborg->passedRate())->toBe(0.0);
});

it('measures wins, trips, turns and scores', function () {
    $report = new SimulationReport([
        new SimulatedGame('a', [NormalBot::class, EasyBot::class], [1, 0], [20, 21], [
            seatResult(0, 50, 2, completed: ['t01'], missed: ['t02']),
            seatResult(1, 90, 1, completed: ['t03', 't04']),
        ], endedByPassing: false),
        new SimulatedGame('b', [EasyBot::class, NormalBot::class], [0, 1], [30, 29], [
            seatResult(0, 70, 1, missed: ['t01']),
            seatResult(1, 70, 1, completed: ['t02']),
        ], endedByPassing: true),
    ]);

    // Game a is won from the first position by Easy. Game b is shared.
    expect($report->winRateAtPosition(0))->toBe(75.0)
        ->and($report->winRateAtPosition(1))->toBe(25.0)
        ->and($report->winRateOf(NormalBot::class))->toBe(25.0)
        ->and($report->tripCompletionRate(['t01', 't02']))->toBe(50.0)
        ->and($report->tripCompletionRate(['t03', 't04']))->toBe(100.0)
        ->and($report->turnsPerSeat())->toBe(25.0)
        ->and($report->averageScore())->toBe(70.0)
        ->and($report->passedRate())->toBe(50.0);
});

it('marks a measure as outside only beyond its range', function (string $measure, SimulationReport $report, string $result) {
    $rows = BalanceTable::rows([2 => $report], $report, $report, ['t01']);

    expect(array_column($rows, 3, 0)[$measure])->toBe($result);
})->with([
    'win rate 41' => ['Win rate, 2 seats, position 1 in turn order (%)', fn () => fixedReport(games: 100, wins: 41), 'OUTSIDE'],
    'win rate 42' => ['Win rate, 2 seats, position 1 in turn order (%)', fn () => fixedReport(games: 100, wins: 42), 'PASS'],
    'win rate 58' => ['Win rate, 2 seats, position 1 in turn order (%)', fn () => fixedReport(games: 100, wins: 58), 'PASS'],
    'win rate 59' => ['Win rate, 2 seats, position 1 in turn order (%)', fn () => fixedReport(games: 100, wins: 59), 'OUTSIDE'],
    'Normal wins 64' => ['Normal beats Easy, 2 seats (%)', fn () => fixedReport(games: 100, wins: 64), 'OUTSIDE'],
    'Normal wins 65' => ['Normal beats Easy, 2 seats (%)', fn () => fixedReport(games: 100, wins: 65), 'PASS'],
    'trips 54' => ['Trips completed by Normal (%)', fn () => fixedReport(completed: 54, missed: 46), 'OUTSIDE'],
    'trips 55' => ['Trips completed by Normal (%)', fn () => fixedReport(completed: 55, missed: 45), 'PASS'],
    'trips 90' => ['Trips completed by Normal (%)', fn () => fixedReport(completed: 90, missed: 10), 'PASS'],
    'trips 91' => ['Trips completed by Normal (%)', fn () => fixedReport(completed: 91, missed: 9), 'OUTSIDE'],
    'turns 14.5' => ['Turns per seat', fn () => fixedReport(turns: [14, 15]), 'OUTSIDE'],
    'turns 15' => ['Turns per seat', fn () => fixedReport(turns: [15, 15]), 'PASS'],
    'turns 35' => ['Turns per seat', fn () => fixedReport(turns: [35, 35]), 'PASS'],
    'turns 35.5' => ['Turns per seat', fn () => fixedReport(turns: [35, 36]), 'OUTSIDE'],
    'passing 0.5' => ['Games ended by passing (%)', fn () => fixedReport(games: 200, passed: 1), 'PASS'],
    'passing 1' => ['Games ended by passing (%)', fn () => fixedReport(games: 100, passed: 1), 'OUTSIDE'],
]);

it('prints the balance table and exits 0 although values are outside their range', function () {
    $this->artisan('game:simulate', ['--games' => 4, '--seed' => 1])
        ->expectsOutputToContain('OUTSIDE')
        ->expectsOutputToContain('Normal beats Easy')
        ->expectsOutputToContain('Turns per seat')
        ->expectsOutputToContain('Island trips')
        ->expectsOutputToContain('Average final score, 5 seats')
        ->assertExitCode(Command::SUCCESS);
});

it('exits 1 and prints the seed when a bot breaks the rules', function () {
    $this->app->bind(NormalBot::class, fn () => cheatingBot());

    $this->artisan('game:simulate', ['--games' => 4, '--seed' => 7])
        ->expectsOutputToContain('7:5:1')
        ->assertExitCode(Command::FAILURE);
});

it('rejects a number of games that cannot be spread evenly', function (string $games) {
    $this->artisan('game:simulate', ['--games' => $games])
        ->expectsOutputToContain('multiple of 4')
        ->assertExitCode(Command::INVALID);
})->with(['0', '10', '-4', 'many', '4abc', '4.9']);
