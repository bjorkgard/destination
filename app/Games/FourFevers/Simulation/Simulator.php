<?php

namespace App\Games\FourFevers\Simulation;

use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\GivesReasons;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\SeatState;
use Closure;
use LogicException;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;
use RuntimeException;

/**
 * Plays matches with bots only, and checks every position on the way.
 */
final readonly class Simulator
{
    private Engine $engine;

    /**
     * @param  (Closure(float, float): void)|null  $onTurn  Gets the seconds that the bot spent on each turn, by the clock and of processor time. They are not in the report, which is the same for the same seed.
     */
    public function __construct(
        private CityMap $map,
        private int $actionLimit = 2000,
        private ?Closure $onTurn = null,
    ) {
        $this->engine = new Engine($map);
    }

    /**
     * @param  Bot  $bot  Plays every seat. The matches have 2, 3 and 4 seats in turn.
     */
    public function run(int $matches, Difficulty $difficulty, Bot $bot, string $seed): SimulationReport
    {
        $finished = [];
        $failures = [];
        $seatCounts = range(Rules::MIN_SEATS, Rules::MAX_SEATS);

        for ($number = 1; $number <= $matches; $number++) {
            // The bot gets its own generator. Sharing the seed of the match would let it predict the decks.
            $random = new Randomizer(new Xoshiro256StarStar(hash('sha256', "bots:{$seed}:{$number}", true)));

            try {
                $finished[] = $this->play($seatCounts[($number - 1) % count($seatCounts)], $difficulty, $bot, "{$seed}:{$number}", $random);
            } catch (LogicException|RuntimeException $exception) {
                // An illegal action is a LogicException, and so is what the engine throws when it cannot go on.
                $failures["{$seed}:{$number}"] = $exception->getMessage();
            }
        }

        return new SimulationReport($finished, $failures);
    }

    /**
     * @throws LogicException|RuntimeException
     */
    private function play(int $seats, Difficulty $difficulty, Bot $bot, string $seed, Randomizer $random): SimulatedMatch
    {
        $check = new PositionCheck($this->map);
        $transition = $this->engine->start($seats, $difficulty, $seed);
        $check->follow($transition);
        $turns = 1;
        $nanoseconds = 0;
        $processorSeconds = 0.0;

        for ($actions = 0; ! $transition->state->isOver(); $actions++) {
            $state = $transition->state;
            $seat = $state->seatToAct();
            $legalActions = $this->engine->legalActions($state, $seat);

            if ($legalActions === [] || $actions === $this->actionLimit) {
                throw new RuntimeException("Stuck after {$actions} actions.");
            }

            $seen = $state->withoutSecrets();
            $startedAt = hrtime(true);
            $processorStartedAt = self::processorTime();
            $action = $bot->choose($seen, $seat, $legalActions, $random);

            // The reason is part of the time for a turn.
            if ($bot instanceof GivesReasons) {
                $bot->reasonFor($seen, $seat, $action);
            }

            $processorSeconds += self::processorTime() - $processorStartedAt;
            $nanoseconds += hrtime(true) - $startedAt;
            $transition = $this->engine->apply($state, $seat, $action);
            $check->follow($transition);
            $isNewTurn = in_array('turn_started', array_column($transition->events, 'type'), true);
            $turns += $isNewTurn ? 1 : 0;

            if ($this->onTurn !== null && ($isNewTurn || $transition->state->isOver())) {
                ($this->onTurn)($nanoseconds / 1e9, $processorSeconds);
                $nanoseconds = 0;
                $processorSeconds = 0.0;
            }
        }

        return new SimulatedMatch(
            roles: array_map(fn (SeatState $seat) => $seat->role, $transition->state->seats),
            loss: $transition->state->loss,
            turns: $turns,
            cures: count($transition->state->cured),
        );
    }

    /**
     * Get the seconds that the processor has worked for this process. Unlike the clock, it does not count what others do on a
     * busy computer.
     */
    private static function processorTime(): float
    {
        $usage = getrusage() ?: throw new RuntimeException('The processor time cannot be read.');

        return $usage['ru_utime.tv_sec'] + $usage['ru_stime.tv_sec'] + ($usage['ru_utime.tv_usec'] + $usage['ru_stime.tv_usec']) / 1e6;
    }
}
