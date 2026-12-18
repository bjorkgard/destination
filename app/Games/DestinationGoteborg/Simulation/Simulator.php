<?php

namespace App\Games\DestinationGoteborg\Simulation;

use App\Games\DestinationGoteborg\Bots\Bot;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\IllegalAction;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\SeatView;
use Random\Engine\Xoshiro256StarStar;
use Random\Randomizer;
use RuntimeException;

/**
 * Plays games with bots only.
 */
final readonly class Simulator
{
    public function __construct(
        private GameMap $map,
        private int $actionLimit = 1000,
    ) {}

    /**
     * @param  list<Bot>  $bots  One for each seat. They move one seat for each game, so that no bot keeps a seat.
     */
    public function run(int $games, int $seats, array $bots, string $seed): SimulationReport
    {
        $finished = [];
        $failures = [];

        for ($number = 1; $number <= $games; $number++) {
            // The bots get their own generator. Sharing the seed of the game would let them predict the deck.
            $random = new Randomizer(new Xoshiro256StarStar(hash('sha256', "bots:{$seed}:{$number}", true)));

            try {
                $finished[] = $this->play($seats, $bots, "{$seed}:{$number}", $random);
            } catch (IllegalAction|RuntimeException $exception) {
                $failures["{$seed}:{$number}"] = $exception->getMessage();
            }

            $bots = [...array_slice($bots, 1), $bots[0]];
        }

        return new SimulationReport($finished, $failures);
    }

    /**
     * @param  list<Bot>  $bots
     *
     * @throws IllegalAction|RuntimeException
     */
    private function play(int $seats, array $bots, string $seed, Randomizer $random): SimulatedGame
    {
        $engine = new Engine($this->map);
        $state = $engine->start($seats, $seed)->state;
        $turns = array_fill(0, $seats, 0);

        for ($actions = 0; $state->phase !== Phase::Finished; $actions++) {
            $seat = $state->seatToAct();
            $legalActions = $seat === null ? [] : $engine->legalActions($state, $seat);

            if ($legalActions === [] || $actions === $this->actionLimit) {
                throw new RuntimeException("Stuck after {$actions} actions.");
            }

            if ($state->phase === Phase::ChooseAction) {
                $turns[$seat]++;
            }

            $action = $bots[$seat]->choose(SeatView::for($this->map, $state, $seat), $legalActions, $random);
            $state = $engine->apply($state, $seat, $action)->state;
        }

        return new SimulatedGame(
            seed: $seed,
            bots: array_map(fn (Bot $bot) => $bot::class, $bots),
            turnOrder: $state->turnOrder,
            turns: array_values($turns),
            results: FinalScore::for($this->map, $state),
            endedByPassing: $state->turnsLeft !== 0,
        );
    }
}
