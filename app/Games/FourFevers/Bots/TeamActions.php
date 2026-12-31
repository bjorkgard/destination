<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Event;
use Closure;

/**
 * What the bots that score positions have in common about actions: which ones they try, and the reasons that need no score.
 */
final class TeamActions
{
    /**
     * Leave out to stop, and the events that the pauses are for.
     *
     * @param  list<Action>  $legalActions
     * @return list<Action>
     */
    public static function ofTurn(array $legalActions): array
    {
        return array_values(array_filter($legalActions, fn (Action $action) => ! $action instanceof Pass
            && ! ($action instanceof PlayEvent && self::isForPauses($action))));
    }

    /**
     * Leave out to throw away an event that can be played.
     *
     * @param  list<Action>  $legalActions
     * @return list<Action>
     */
    public static function toLimit(array $legalActions): array
    {
        $playable = array_column(array_filter($legalActions, fn (Action $action) => $action instanceof PlayEvent), 'event');

        return array_values(array_filter($legalActions, fn (Action $action) => ! $action instanceof Discard
            || ! in_array(Event::tryFrom($action->card), $playable, true)));
    }

    /**
     * @param  Closure(): (Reason|null)  $byScore  Gives the reason for an action whose kind does not tell it.
     */
    public static function reasonFor(Action $action, Closure $byScore): ?Reason
    {
        return match (true) {
            $action instanceof FindCure, $action instanceof Answer, $action instanceof OrderForecast, $action instanceof GoOn => null,
            $action instanceof Pass => new Reason(ReasonKind::NothingBetter),
            $action instanceof Discard => new Reason(ReasonKind::Spare),
            $action instanceof PlayEvent && self::isForPauses($action) => new Reason(ReasonKind::Danger, cityId: $action->cityId),
            default => $byScore(),
        };
    }

    private static function isForPauses(PlayEvent $action): bool
    {
        return in_array($action->event, [Event::Forecast, Event::OneQuietNight, Event::ResilientPopulation], true);
    }
}
