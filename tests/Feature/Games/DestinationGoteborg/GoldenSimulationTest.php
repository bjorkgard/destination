<?php

use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\SeatView;
use Illuminate\Support\Facades\Artisan;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;

/**
 * Golden fixtures prove that moving the game code does not change its behaviour.
 * Regenerate with `GOLDEN_UPDATE=1 php artisan test --compact tests/Feature/Games/DestinationGoteborg/GoldenSimulationTest.php`.
 */
function assertGolden(string $path, string $actual): void
{
    if (getenv('GOLDEN_UPDATE') === '1') {
        file_put_contents($path, $actual);
    }

    expect($actual)->toBe(
        file_get_contents($path),
        "Golden fixture {$path} differs. Regenerate with GOLDEN_UPDATE=1 php artisan test --compact tests/Feature/Games/DestinationGoteborg/GoldenSimulationTest.php, and only for an intended rule change.",
    );
}

/**
 * Plays one game as the simulator does and records, for each applied action, the index chosen in the legal list and a hash of the state.
 *
 * @return list<array{int, string}>
 */
function traceGame(int $seats, string $seed): array
{
    $map = GameMap::fromFile(resource_path('maps/goteborg.json'));
    $engine = new Engine($map);
    $bot = app(NormalBot::class);
    $random = new Randomizer(new Xoshiro256StarStar(hash('sha256', "bots:{$seed}:1", true)));
    $state = $engine->start($seats, "{$seed}:1")->state;
    $trace = [];

    while ($state->phase !== Phase::Finished) {
        $seat = $state->seatToAct();
        $legalActions = $engine->legalActions($state, $seat);
        $action = $bot->choose(SeatView::for($map, $state, $seat), $legalActions, $random);
        $state = $engine->apply($state, $seat, $action)->state;
        $trace[] = [array_search($action, $legalActions, false), hash('sha256', json_encode($state->toArray()))];
    }

    return $trace;
}

it('prints the same simulation report for a fixed seed', function () {
    Artisan::call('game:simulate', ['--seed' => 1, '--games' => 8]);

    assertGolden(base_path('tests/Fixtures/simulation/seed-1.txt'), Artisan::output());
});

it('reaches the same state after every action of two seeded bot games', function () {
    $trace = ['2-seats' => traceGame(2, 'trace-a'), '4-seats' => traceGame(4, 'trace-b')];

    assertGolden(base_path('tests/Fixtures/simulation/trace.json'), json_encode($trace, JSON_PRETTY_PRINT)."\n");
});
