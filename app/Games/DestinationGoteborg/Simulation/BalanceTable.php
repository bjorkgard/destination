<?php

namespace App\Games\DestinationGoteborg\Simulation;

use App\Games\DestinationGoteborg\Bots\NormalBot;

/**
 * Compares the measures of simulated games with the ranges that a balanced game should stay in.
 */
final class BalanceTable
{
    /** How far a win rate may be from an even share, in percentage points. */
    private const int WIN_RATE_MARGIN = 8;

    /**
     * @param  array<int, SimulationReport>  $reports  By seat count.
     * @param  list<string>  $tripIds
     * @return list<array{string, string, string, string}> Measure, measured value, range, and PASS or OUTSIDE.
     */
    public static function rows(array $reports, SimulationReport $all, SimulationReport $duels, array $tripIds): array
    {
        $rows = [];

        foreach ($reports as $seats => $report) {
            for ($position = 0; $position < $seats; $position++) {
                $rows[] = self::row(
                    "Win rate, {$seats} seats, position ".($position + 1).' in turn order (%)',
                    $report->winRateAtPosition($position),
                    100 / $seats - self::WIN_RATE_MARGIN,
                    100 / $seats + self::WIN_RATE_MARGIN,
                );
            }
        }

        $rows[] = self::row('Normal beats Easy, 2 seats (%)', $duels->winRateOf(NormalBot::class), 65, 100);
        $rows[] = self::row('Trips completed by Normal (%)', $all->tripCompletionRate($tripIds), 55, 90);
        $rows[] = self::row('Turns per seat', $all->turnsPerSeat(), 15, 35);

        $passed = $all->passedRate();
        $rows[] = ['Games ended by passing (%)', self::number($passed), 'under 1', $passed < 1 ? 'PASS' : 'OUTSIDE'];

        return $rows;
    }

    public static function number(float $value): string
    {
        return number_format($value, 1);
    }

    /**
     * @return array{string, string, string, string}
     */
    private static function row(string $measure, float $value, float $lowest, float $highest): array
    {
        return [
            $measure,
            self::number($value),
            self::number($lowest).' to '.self::number($highest),
            $value >= $lowest && $value <= $highest ? 'PASS' : 'OUTSIDE',
        ];
    }
}
