<?php

namespace App\Games\FourFevers\Console;

use App\Enums\BotLevel;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\Simulation\SimulationReport;
use App\Games\FourFevers\Simulation\Simulator;
use Closure;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Str;

#[Signature('four-fevers:simulate
    {--matches=1000 : Number of matches at each difficulty}
    {--seed=1 : The same seed plays the same matches}
    {--level=easy : The level of the bots}')]
#[Description('Play Four Fevers matches with bots only, check every position and print the results')]
class SimulateMatches extends Command
{
    public function handle(#[WorldMap] CityMap $map): int
    {
        $matches = filter_var($this->option('matches'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);

        if ($matches === false) {
            $this->components->error('The number of matches must be a positive whole number.');

            return self::INVALID;
        }

        $seed = $this->option('seed');

        if ($seed === null) {
            $this->components->error('The seed needs a value.');

            return self::INVALID;
        }

        $level = BotLevel::tryFrom((string) $this->option('level'));

        if (! in_array($level, LevelBots::levels(), true)) {
            $this->components->error('The level must be one of: '.implode(', ', array_column(LevelBots::levels(), 'value')).'.');

            return self::INVALID;
        }

        $bot = LevelBots::for($level);
        $longestTurn = $longestProcessorTime = 0.0;
        $simulator = new Simulator($map, onTurn: function (float $seconds, float $processorSeconds) use (&$longestTurn, &$longestProcessorTime): void {
            $longestTurn = max($longestTurn, $seconds);
            $longestProcessorTime = max($longestProcessorTime, $processorSeconds);
        });
        $reports = array_map(fn (Difficulty $difficulty) => $simulator->run($matches, $difficulty, $bot, $seed), Difficulty::cases());
        $columns = array_map(fn (Difficulty $difficulty) => "{$difficulty->epidemicCards()} Epidemic cards", Difficulty::cases());

        $this->line("{$matches} matches with {$level->value} bots at each difficulty. Seed {$seed}. \"1.0% of 300\" is a share of 300 finished matches.");
        $this->table(['Measure', ...$columns], $this->rows($reports));
        $this->line('The longest turn took '.number_format($longestTurn, 2).' s of thinking by the clock, and '.number_format($longestProcessorTime, 2).' s of processor time.');

        foreach ($reports as $index => $report) {
            foreach ($report->failures as $matchSeed => $reason) {
                $this->components->error("Match {$matchSeed} with {$columns[$index]} failed. {$reason}");
            }
        }

        return array_all($reports, fn (SimulationReport $report) => $report->failures === []) ? self::SUCCESS : self::FAILURE;
    }

    /**
     * @param  list<SimulationReport>  $reports  By difficulty.
     * @return list<list<string>>
     */
    private function rows(array $reports): array
    {
        $row = fn (string $measure, Closure $value): array => [$measure, ...array_map($value, $reports)];
        $wins = fn (SimulationReport $report): string => $this->share($report->winRate(), $report);
        $losses = fn (Loss $loss): Closure => fn (SimulationReport $report): string => $this->share($report->lossRate($loss), $report);

        return [
            $row('Win rate', $wins),
            ...array_map(
                fn (int $seats) => $row("Win rate, {$seats} seats", fn (SimulationReport $report) => $wins($report->withSeats($seats))),
                range(Rules::MIN_SEATS, Rules::MAX_SEATS),
            ),
            $row('Lost to outbreaks', $losses(Loss::Outbreaks)),
            $row('Lost to missing pieces', $losses(Loss::Pieces)),
            $row('Lost to too few player cards', $losses(Loss::PlayerCards)),
            $row('Turns per match', fn (SimulationReport $report) => number_format($report->turnsPerMatch(), 1)),
            $row('Cures per match', fn (SimulationReport $report) => number_format($report->curesPerMatch(), 2)),
            ...array_map(
                fn (Role $role) => $row('Win rate with '.Str::headline($role->value), fn (SimulationReport $report) => $wins($report->withRole($role))),
                Role::cases(),
            ),
        ];
    }

    private function share(float $rate, SimulationReport $report): string
    {
        return number_format($rate, 1).'% of '.count($report->matches);
    }
}
