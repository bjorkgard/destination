<?php

namespace App\Games\FourFevers;

use App\Models\GameEvent as StoredEvent;

/**
 * Finds the actions of a turn among its events, without those that were taken back.
 */
final readonly class TakenActions
{
    /**
     * @param  iterable<StoredEvent>  $events  Those of one turn, in order.
     * @return list<StoredEvent>
     */
    public static function among(iterable $events): array
    {
        $steps = [];
        $previous = null;

        foreach ($events as $event) {
            if ($event->type === 'action_taken_back') {
                array_pop($steps);
            } elseif ($event->type === 'passed' || self::spentAction($event, $previous)) {
                $steps[] = $event;
            }

            $previous = $event;
        }

        // To stop is not an action, but it can be taken back.
        return array_values(array_filter($steps, fn (StoredEvent $event) => $event->type !== 'passed'));
    }

    private static function spentAction(StoredEvent $event, ?StoredEvent $previous): bool
    {
        return match ($event->type) {
            'pawn_moved', 'pawn_moved_by_other' => $event->public['kind'] !== MoveKind::Airlift->value,
            // Government Grant builds right after it is played. Any other event can come right before a station that took an action.
            'station_built' => $previous?->type !== 'event_played' || $previous->public['event'] !== Event::GovernmentGrant->value,
            'fever_treated', 'card_shared', 'cure_found', 'event_stored' => true,
            default => false,
        };
    }
}
