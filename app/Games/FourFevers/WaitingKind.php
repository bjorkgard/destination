<?php

namespace App\Games\FourFevers;

/**
 * What a match waits for. It is saved with the clock of a room.
 */
enum WaitingKind: string
{
    /** The match is over. */
    case Nobody = 'nobody';
    case Answer = 'answer';
    case Forecast = 'forecast';
    case Discard = 'discard';
    /** An event of someone who has pressed "Wait". */
    case Event = 'event';
    case Turn = 'turn';
    /** Someone who can press "Wait" in the turn of a bot. */
    case Pause = 'pause';
    case Bot = 'bot';

    /**
     * Get the time that a person has. A turn has what is left of its own, see Clock.
     */
    public function seconds(): ?int
    {
        return match ($this) {
            self::Answer, self::Forecast, self::Discard => Clock::ANSWER_SECONDS,
            self::Event => Clock::EVENT_SECONDS,
            self::Pause => Clock::PAUSE_SECONDS,
            self::Nobody, self::Turn, self::Bot => null,
        };
    }
}
