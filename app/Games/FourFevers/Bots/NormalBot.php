<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\Movement;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Roles;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;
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
    // The points of the score, which were set by trial. Only how they compare with each other matters.

    /** What a city costs for the pieces of one fever there. */
    private const array DANGER = [1 => 1, 2 => 3, 3 => 9];

    /** The share of the danger that is left when a role keeps outbreaks away. Below a third, to treat three pieces would cost points. */
    private const float DANGER_WHEN_PROTECTED = 0.75;

    /** The share that is left when the infection card of the city is in the discard pile. */
    private const float DANGER_WHEN_DISCARDED = 0.6;

    /** The share that is left when the infection card of the city is out of the match. */
    private const float DANGER_WHEN_REMOVED = 0.3;

    /** The share of the danger that a pawn in the city takes away. Farther away it is less. */
    private const float NEARNESS = 0.5;

    /** For each fever that is cured. */
    private const int CURE = 60;

    /** For the cards of the seat that is closest to a cure, counted so that each card is worth more than the one before. */
    private const int CLOSEST_HAND = 4;

    /** For a hand with all the cards for a cure, and what each step to the nearest station takes away. */
    private const int READY = 25;

    private const int STEP_TO_STATION = 3;

    /** For a card that a teammate can hand over. Farther away it is less. */
    private const int MEETING = 5;

    /** For each event card in a hand. */
    private const int EVENT = 4;

    /** For each city card in a hand. */
    private const float CARD = 0.3;

    /** For each card of a fever that is cured, in place of CARD. */
    private const float CARD_OF_CURED_FEVER = 0.5;

    /** Scores that differ less are equal. */
    private const float TOLERANCE = 1e-9;

    private Engine $engine;

    private Roles $roles;

    private EasyBot $easyBot;

    /** @var array<string, array<string, int>> The number of links between two cities. */
    private array $distances;

    public function __construct(#[WorldMap] private CityMap $map)
    {
        $this->engine = new Engine($map);
        $this->roles = new Roles($map, new Movement($map));
        $this->easyBot = new EasyBot($map);
        $this->distances = array_map(fn (string $cityId) => $map->distancesFrom($cityId), array_combine(array_keys($map->cities), array_keys($map->cities)));
    }

    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random): Action
    {
        $isOverHandLimit = $seen->seatOverHandLimit() !== null;

        if ($seen->question !== null || $seen->forecastSeat !== null || (! $isOverHandLimit && $seen->phase !== Phase::Actions)) {
            return $this->easyBot->choose($seen, $seat, $legalActions, $random);
        }

        $cure = array_find($legalActions, fn (Action $action) => $action instanceof FindCure);

        if ($cure !== null) {
            return $cure;
        }

        $actions = $isOverHandLimit ? $this->waysToLimit($legalActions) : $this->actionsOfTurn($legalActions);
        $scores = array_map(fn (Action $action) => array_sum($this->score($this->after($seen, $seat, $action))), $actions);
        // An action must be better than to stop, which the last legal action is. A hand over the limit cannot stop.
        $least = $isOverHandLimit ? -INF : array_sum($this->score($seen)) + self::TOLERANCE;
        $highest = max([$least, ...$scores]);

        if ($highest === $least) {
            return array_last($legalActions);
        }

        $best = array_keys(array_filter($scores, fn (float $score) => $score >= $highest - self::TOLERANCE));

        return $actions[$best[$random->getInt(0, count($best) - 1)]];
    }

    public function reasonFor(GameState $seen, int $seat, Action $action): ?Reason
    {
        return match (true) {
            $action instanceof FindCure, $action instanceof Answer, $action instanceof OrderForecast, $action instanceof GoOn => null,
            $action instanceof Pass => new Reason(ReasonKind::NothingBetter),
            $action instanceof Discard => new Reason(ReasonKind::Spare),
            $action instanceof FetchEvent => new Reason(ReasonKind::Event),
            $action instanceof PlayEvent && self::isForPauses($action) => new Reason(ReasonKind::Danger, cityId: $action->cityId),
            default => $this->biggestGain($this->score($seen), $this->score($this->after($seen, $seat, $action))),
        };
    }

    /**
     * @param  array<string, float>  $before  The parts of the score.
     * @param  array<string, float>  $after
     */
    private function biggestGain(array $before, array $after): ?Reason
    {
        $gains = [];

        foreach (array_keys($before + $after) as $part) {
            $gains[$part] = ($after[$part] ?? 0) - ($before[$part] ?? 0);
        }

        $gain = max([0, ...$gains]);
        $part = $gain > self::TOLERANCE ? array_search($gain, $gains, true) : false;

        return match (true) {
            $part === false => null,
            isset($this->map->cities[$part]) => new Reason(ReasonKind::Danger, cityId: $part),
            default => new Reason(ReasonKind::Cure, fever: Fever::from($part)),
        };
    }

    /**
     * Leave out to stop, and the events that the pauses are for.
     *
     * @param  list<Action>  $legalActions
     * @return list<Action>
     */
    private function actionsOfTurn(array $legalActions): array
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
    private function waysToLimit(array $legalActions): array
    {
        $playable = array_column(array_filter($legalActions, fn (Action $action) => $action instanceof PlayEvent), 'event');

        return array_values(array_filter($legalActions, fn (Action $action) => ! $action instanceof Discard
            || ! in_array(Event::tryFrom($action->card), $playable, true)));
    }

    private static function isForPauses(PlayEvent $action): bool
    {
        return in_array($action->event, [Event::Forecast, Event::OneQuietNight, Event::ResilientPopulation], true);
    }

    /**
     * Get the position after the action. A teammate who is asked says yes.
     */
    private function after(GameState $seen, int $seat, Action $action): GameState
    {
        $state = $this->engine->apply($seen, $seat, $action)->state;

        return $state->question === null ? $state : $this->engine->apply($state, $state->question->askedSeat, new Answer(true))->state;
    }

    /**
     * Get the parts of the score of a position: one for each city with pieces, one for each fever, and one for the events.
     *
     * @return array<string, float>
     */
    private function score(GameState $state): array
    {
        $toStation = $this->distancesToStation($state->stations);
        // A shuttle flight between two stations is one step.
        $steps = fn (string $from, string $to): int => min($this->distances[$from][$to], $toStation[$from] + 1 + $toStation[$to]);
        $score = ['events' => 0.0];

        foreach (array_keys($state->pieces) as $cityId) {
            // There are always seats, and the first number is more than any distance.
            $stepsToPawn = min(PHP_INT_MAX, ...array_map(fn (SeatState $seat) => $steps($seat->cityId, $cityId), $state->seats));
            $score[$cityId] = -$this->danger($state, $cityId) * (1 - self::NEARNESS / (1 + $stepsToPawn));
        }

        $hands = [];

        foreach ($state->seats as $seat => $holder) {
            $events = [...Event::among($holder->cards), ...array_filter([$holder->storedEvent])];
            $score['events'] += self::EVENT * count($events);

            foreach (array_filter($holder->cards, fn (string $card) => isset($this->map->cities[$card])) as $card) {
                $hands[$state->fevers[$this->map->city($card)->region->value]->value][$seat][] = $card;
            }
        }

        foreach (Fever::cases() as $fever) {
            $handsOfFever = $hands[$fever->value] ?? [];
            $cards = array_sum(array_map(count(...), $handsOfFever));
            $score[$fever->value] = $state->isCured($fever)
                ? self::CURE + self::CARD_OF_CURED_FEVER * $cards
                : self::CARD * $cards + max(0, ...array_map(
                    fn (int $seat) => $this->closeness($state, $seat, $handsOfFever, $toStation[$state->seats[$seat]->cityId], $steps),
                    array_keys($state->seats),
                ));
        }

        return $score;
    }

    /**
     * Get the number of links from every city to the nearest station.
     *
     * @param  list<string>  $stations
     * @return array<string, int>
     */
    private function distancesToStation(array $stations): array
    {
        $toStation = $this->distances[$stations[0]];

        foreach (array_slice($stations, 1) as $station) {
            foreach ($this->distances[$station] as $cityId => $distance) {
                $toStation[$cityId] = min($toStation[$cityId], $distance);
            }
        }

        return $toStation;
    }

    /**
     * Get what the pieces in the city cost while no pawn is near.
     */
    private function danger(GameState $state, string $cityId): float
    {
        $danger = 0.0;

        foreach ($state->pieces[$cityId] as $fever => $pieces) {
            $isProtected = $pieces === Rules::PIECES_PER_CITY && $this->roles->isProtected($state, $cityId, Fever::from($fever));
            $danger += self::DANGER[$pieces] * ($isProtected ? self::DANGER_WHEN_PROTECTED : 1);
        }

        return $danger * match (true) {
            in_array($cityId, $state->infectionDiscard, true) => self::DANGER_WHEN_DISCARDED,
            in_array($cityId, $state->infectionDeck, true) => 1,
            default => self::DANGER_WHEN_REMOVED,
        };
    }

    /**
     * Get how close the seat is to a cure for the fever that the cards belong to.
     *
     * @param  array<int, non-empty-list<string>>  $hands  The cards of the fever, by seat.
     * @param  callable(string, string): int  $steps  The way between two cities.
     */
    private function closeness(GameState $state, int $seat, array $hands, int $stepsToStation, callable $steps): float
    {
        $needed = $this->roles->cardsForCure($state, $seat);
        $held = min($needed, count($hands[$seat] ?? []));
        $closeness = self::CLOSEST_HAND * $held ** 2 / $needed;

        if ($held === $needed) {
            return $closeness + self::READY - self::STEP_TO_STATION * $stepsToStation;
        }

        $cityId = $state->seats[$seat]->cityId;
        $stepsToCard = [];

        foreach (array_diff_key($hands, [$seat => true]) as $giver => $cards) {
            $giverCityId = $state->seats[$giver]->cityId;
            // A card that can be given where the receiver stands can be given anywhere, and any other only in its own city.
            $cardsToGive = $this->roles->cardsToGive($state->withSeat($giver, cityId: $cityId), $giver);

            foreach ($cards as $card) {
                $stepsToCard[] = in_array($card, $cardsToGive, true) ? $steps($giverCityId, $cityId) : $steps($cityId, $card) + $steps($giverCityId, $card);
            }
        }

        return $stepsToCard === [] ? $closeness : $closeness + self::MEETING * ($held + 1) / $needed / (1 + min($stepsToCard) / 2);
    }
}
