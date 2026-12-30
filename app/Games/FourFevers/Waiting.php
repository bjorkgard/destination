<?php

namespace App\Games\FourFevers;

use App\Enums\BotLevel;

/**
 * Whom a room waits for, worked out from the match alone. The clock and what each person can choose both follow it.
 */
final readonly class Waiting
{
    /**
     * @param  int|null  $seat  Null when the match is over, and at a pause, which is for everyone who holds an event.
     */
    public function __construct(
        public WaitingKind $kind,
        public ?int $seat = null,
    ) {}

    /**
     * Get the first that fits.
     *
     * @param  array<int, BotLevel>  $bots  The seats that a bot plays, see MatchState::botLevels().
     */
    public static function for(MatchState $match, array $bots, Engine $engine): self
    {
        $position = $match->position;

        if ($position->isOver()) {
            return new self(WaitingKind::Nobody);
        }

        $seat = $position->seatToAct();
        // In the order of seatToAct().
        $beforeTurn = match (true) {
            $position->question !== null => WaitingKind::Answer,
            $position->forecastSeat !== null => WaitingKind::Forecast,
            $position->seatOverHandLimit() !== null => WaitingKind::Discard,
            default => null,
        };

        if ($beforeTurn !== null) {
            return new self(isset($bots[$seat]) ? WaitingKind::Bot : $beforeTurn, $seat);
        }

        $holders = $match->holders($engine, $bots);
        $waiter = array_first(array_intersect($holders, $match->waits));

        return match (true) {
            $waiter !== null => new self(WaitingKind::Event, $waiter),
            ! isset($bots[$seat]) => new self(WaitingKind::Turn, $seat),
            array_diff($holders, $match->passes, $match->silent) !== [] => new self(WaitingKind::Pause),
            default => new self(WaitingKind::Bot, $seat),
        };
    }
}
