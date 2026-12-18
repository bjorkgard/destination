<?php

namespace App\Games\DestinationGoteborg\Console;

use App\Games\DestinationGoteborg\Bots\EasyBot;
use App\Games\DestinationGoteborg\Bots\NormalBot;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\Simulation\BalanceTable;
use App\Games\DestinationGoteborg\Simulation\SimulationReport;
use App\Games\DestinationGoteborg\Simulation\Simulator;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('game:simulate
    {--games=1000 : Number of games with Normal bots, spread evenly over the seat counts}
    {--seed=1 : The same seed plays the same games}')]
#[Description('Play games with bots only and print the balance table')]
class SimulateGames extends Command
{
    /** Trips to the two islands, which two claims by another seat can cut off. */
    private const array ISLAND_TRIPS = ['t25', 't28', 't29', 't31', 't34', 't38'];

    public function handle(): int
    {
        $seatCounts = range(Rules::MIN_SEATS, Rules::MAX_SEATS);
        $games = filter_var($this->option('games'), FILTER_VALIDATE_INT);

        if ($games === false || $games < 1 || $games % count($seatCounts) !== 0) {
            $this->components->error('The number of games must be a positive multiple of '.count($seatCounts).'.');

            return self::INVALID;
        }

        $gamesPerRun = intdiv($games, count($seatCounts));
        $seed = $this->option('seed');
        $map = GameMap::fromFile(resource_path('maps/goteborg.json'));
        $simulator = new Simulator($map);
        $normal = $this->laravel->make(NormalBot::class);
        $easy = $this->laravel->make(EasyBot::class);

        $reports = [];

        foreach ($seatCounts as $seats) {
            $reports[$seats] = $simulator->run($gamesPerRun, $seats, array_fill(0, $seats, $normal), "{$seed}:{$seats}");
        }

        $duels = $simulator->run($gamesPerRun, 2, [$normal, $easy], "{$seed}:easy");
        $all = new SimulationReport(
            array_merge(...array_column($reports, 'games')),
            array_merge($duels->failures, ...array_column($reports, 'failures')),
        );

        $this->line("{$games} games with Normal bots, {$gamesPerRun} for each seat count. {$gamesPerRun} games of Normal against Easy. Seed {$seed}.");
        $this->table(['Measure', 'Measured', 'Range', 'Result'], BalanceTable::rows($reports, $all, $duels, array_keys($map->trips)));
        $this->printOtherMeasures($reports, $all, array_keys($map->trips));

        foreach ($all->failures as $gameSeed => $reason) {
            $this->components->error("Game {$gameSeed} did not finish. {$reason}");
        }

        return $all->failures === [] ? self::SUCCESS : self::FAILURE;
    }

    /**
     * @param  array<int, SimulationReport>  $reports  By seat count.
     * @param  list<string>  $tripIds
     */
    private function printOtherMeasures(array $reports, SimulationReport $all, array $tripIds): void
    {
        $rows = [
            ['Island trips completed by Normal (%)', BalanceTable::number($all->tripCompletionRate(self::ISLAND_TRIPS))],
            ['Other trips completed by Normal (%)', BalanceTable::number($all->tripCompletionRate(array_values(array_diff($tripIds, self::ISLAND_TRIPS))))],
        ];

        foreach ($reports as $seats => $report) {
            $rows[] = ["Average final score, {$seats} seats", BalanceTable::number($report->averageScore())];
        }

        $this->table(['Other measure', 'Measured'], $rows);
    }
}
