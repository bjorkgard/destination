<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use LogicException;
use Random\Randomizer;

final readonly class RunBots
{
    public function __construct(private Engine $engine) {}

    /**
     * Let the bots act one step at a time, until the match is over, waits for a person, or has a person who holds an event
     * that fits (R13.3).
     *
     * @param  array<int, BotLevel>  $levels  By seat.
     * @param  bool  $passesPause  Whether a person has just said "go on", so that the first step comes without asking again.
     */
    public function handle(MatchState $match, array $levels, bool $passesPause = false): MatchState
    {
        $bots = array_map(LevelBots::for(...), $levels);

        while (! $match->position->isOver()) {
            $seat = $match->position->seatToAct();

            if (! isset($bots[$seat]) || (! $passesPause && $this->canPersonAct($match, $levels))) {
                break;
            }

            $match = $this->act($match, $seat, $bots[$seat]);
            $passesPause = false;
        }

        return $match;
    }

    /**
     * @param  array<int, BotLevel>  $levels
     */
    private function canPersonAct(MatchState $match, array $levels): bool
    {
        return array_any(
            array_keys(array_diff_key($match->position->seats, $levels)),
            fn (int $seat) => $this->engine->legalActions($match->position, $seat) !== [],
        );
    }

    private function act(MatchState $match, int $seat, Bot $bot): MatchState
    {
        $legalActions = $match->withoutDeclined($seat, $this->engine->legalActions($match->position, $seat));

        if ($legalActions === []) {
            throw new LogicException("Seat {$seat} has no action to make.");
        }

        // The generator never comes from the seed of the match, because the bots could then predict the decks.
        $action = $bot->choose($match->position->withoutSecrets(), $seat, $legalActions, new Randomizer);

        return $match->after($action, $this->engine->apply($match->position, $seat, $action));
    }
}
