<?php

namespace App\Games\FourFevers;

use Carbon\CarbonImmutable;

/**
 * The one clock of a room (R13.5): whom it is for, when it ends, and how much was left of the turn when it was set.
 */
final readonly class Clock
{
    /** For all four actions and the steps after the draw. */
    public const int TURN_SECONDS = 180;

    /** To answer a question, to order a Forecast, or to discard down to the limit. */
    public const int ANSWER_SECONDS = 60;

    /** To play an event after "Wait". */
    public const int EVENT_SECONDS = 30;

    /** To press "Wait" in the turn of a bot. */
    public const int PAUSE_SECONDS = 20;

    /** The time after the end in which a move still counts, because it takes time to arrive. */
    public const int GRACE_SECONDS = 1;

    /**
     * @param  CarbonImmutable|null  $endsAt  Null while a bot is to act and when the match is over. The platform stores it as the deadline of the match.
     */
    public function __construct(
        public Waiting $waiting,
        public int $turnSeconds,
        public ?CarbonImmutable $endsAt,
    ) {}

    /**
     * Get the clock for whom the match now waits for. The one that runs goes on while it is the same person for the same
     * kind. The clock of the turn stands still while the match waits for another, a bot too.
     *
     * @param  self|null  $previous  Null at the start of a turn.
     * @param  bool  $isSamePause  Whether nothing has happened since the previous clock was set. Each pause in the turn of a bot has a time of its own.
     */
    public static function next(?self $previous, Waiting $waiting, bool $isSamePause, CarbonImmutable $now): self
    {
        if ($previous !== null
            && $previous->waiting->kind === $waiting->kind
            && $previous->waiting->seat === $waiting->seat
            && ($isSamePause || $waiting->kind !== WaitingKind::Pause)) {
            return $previous;
        }

        // Whole seconds, as the database stores it.
        $now = $now->startOfSecond();
        $turnSeconds = match (true) {
            $previous === null => self::TURN_SECONDS,
            $previous->waiting->kind === WaitingKind::Turn => max(0, (int) $now->diffInSeconds($previous->endsAt)),
            default => $previous->turnSeconds,
        };
        $seconds = $waiting->kind === WaitingKind::Turn ? $turnSeconds : $waiting->kind->seconds();

        return new self($waiting, $turnSeconds, $seconds === null ? null : $now->addSeconds($seconds));
    }

    /**
     * @return array{kind: string, seat: int|null, turnSeconds: int}
     */
    public function toArray(): array
    {
        return ['kind' => $this->waiting->kind->value, 'seat' => $this->waiting->seat, 'turnSeconds' => $this->turnSeconds];
    }

    /**
     * @param  array{kind: string, seat: int|null, turnSeconds: int}  $data
     */
    public static function fromArray(array $data, ?CarbonImmutable $endsAt): self
    {
        return new self(new Waiting(WaitingKind::from($data['kind']), $data['seat']), $data['turnSeconds'], $endsAt);
    }
}
