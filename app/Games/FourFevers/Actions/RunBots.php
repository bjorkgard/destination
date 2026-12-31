<?php

namespace App\Games\FourFevers\Actions;

use App\Enums\BotLevel;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\GivesReasons;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use LogicException;
use Random\Randomizer;

final readonly class RunBots
{
    public function __construct(private Engine $engine) {}

    /**
     * Let the bots of a solo match act one step at a time, until it is over, waits for a person, or has a person who holds
     * an event that fits (R13.3).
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

            $match = $this->act($match, $seat, $bots[$seat], $levels);
            $passesPause = false;
        }

        return $match;
    }

    /**
     * Let the bot that a room waits for make one action.
     *
     * @param  array<int, BotLevel>  $levels  By seat.
     */
    public function step(MatchState $match, array $levels): MatchState
    {
        $seat = $match->position->seatToAct();

        return $this->act($match, $seat, LevelBots::for($levels[$seat]), $levels);
    }

    /**
     * Discard what a bot would for a seat over the hand limit, without playing any of its events (R13.5).
     *
     * @param  array<int, BotLevel>  $levels  By seat.
     */
    public function discardToLimit(MatchState $match, int $seat, array $levels): MatchState
    {
        $bot = LevelBots::for(LevelBots::TAKEOVER);

        while ($match->position->seatOverHandLimit() === $seat) {
            $discards = array_filter($this->engine->legalActions($match->position, $seat), fn (Action $action) => $action instanceof Discard);
            $match = $this->choose($match, $seat, $bot, array_values($discards), $levels);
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

    /**
     * @param  array<int, BotLevel>  $levels
     */
    private function act(MatchState $match, int $seat, Bot $bot, array $levels): MatchState
    {
        $legalActions = $match->withoutDeclined($seat, $this->engine->legalActions($match->position, $seat));

        return $this->choose($match, $seat, $bot, $legalActions, $levels);
    }

    /**
     * @param  list<Action>  $actions
     * @param  array<int, BotLevel>  $levels
     */
    private function choose(MatchState $match, int $seat, Bot $bot, array $actions, array $levels): MatchState
    {
        if ($actions === []) {
            throw new LogicException("Seat {$seat} has no action to make.");
        }

        // The generator never comes from the seed of the match, because the bots could then predict the decks.
        $seen = $match->position->withoutSecrets();
        $action = $bot->choose($seen, $seat, $actions, new Randomizer, $match->refusingSeats($seat));
        $reason = $bot instanceof GivesReasons ? $bot->reasonFor($seen, $seat, $action) : null;

        return $match->play($this->engine, $seat, $action, $levels, $reason);
    }
}
