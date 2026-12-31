<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\State\GameState;
use Random\Randomizer;

/**
 * Tries each action with the rules of the game, gives the position after it a score for the whole team, and takes the
 * best. It looks one action ahead, and the distances in the score lead it towards a goal over several turns. An ability
 * of a role is an action like all others, so no role needs a rule of its own.
 *
 * Questions, the order of a Forecast and the pauses are left to the easy bot.
 */
final readonly class NormalBot implements Bot, GivesReasons
{
    private Engine $engine;

    private TeamScore $score;

    private EasyBot $easyBot;

    public function __construct(#[WorldMap] CityMap $map)
    {
        $this->engine = new Engine($map);
        $this->score = new TeamScore($map);
        $this->easyBot = new EasyBot($map);
    }

    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
    {
        $isOverHandLimit = $seen->seatOverHandLimit() !== null;

        if ($seen->question !== null || $seen->forecastSeat !== null || (! $isOverHandLimit && $seen->phase !== Phase::Actions)) {
            return $this->easyBot->choose($seen, $seat, $legalActions, $random);
        }

        $cure = array_find($legalActions, fn (Action $action) => $action instanceof FindCure);

        if ($cure !== null) {
            return $cure;
        }

        $actions = $isOverHandLimit ? TeamActions::toLimit($legalActions) : TeamActions::ofTurn($legalActions);
        $scores = array_map(fn (Action $action) => array_sum($this->score->of($this->engine->outcomeOf($seen, $seat, $action))), $actions);
        // An action must be better than to stop, which the last legal action is. A hand over the limit cannot stop.
        $least = $isOverHandLimit ? -INF : array_sum($this->score->of($seen)) + TeamScore::TOLERANCE;
        $highest = max([$least, ...$scores]);

        if ($highest === $least) {
            return array_last($legalActions);
        }

        $best = array_keys(array_filter($scores, fn (float $score) => $score >= $highest - TeamScore::TOLERANCE));

        return $actions[$best[$random->getInt(0, count($best) - 1)]];
    }

    public function reasonFor(GameState $seen, int $seat, Action $action): ?Reason
    {
        return TeamActions::reasonFor($action, fn (): ?Reason => $this->score->biggestGain(
            $this->score->of($seen),
            $this->score->of($this->engine->outcomeOf($seen, $seat, $action)),
        ));
    }
}
