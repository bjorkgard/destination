<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Movement;
use App\Games\FourFevers\Roles;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;

/**
 * Gives a position a score for the whole team. The distances in it lead a bot towards a goal over several turns.
 */
final readonly class TeamScore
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
    public const float TOLERANCE = 1e-9;

    /** The part of the score for the events. The others have the ID of a city or the value of a fever. */
    public const string EVENTS = 'events';

    private Roles $roles;

    /** @var array<string, array<string, int>> The number of links between two cities. */
    private array $distances;

    public function __construct(private CityMap $map)
    {
        $this->roles = new Roles($map, new Movement($map));
        $this->distances = array_map(fn (string $cityId) => $map->distancesFrom($cityId), array_combine(array_keys($map->cities), array_keys($map->cities)));
    }

    /**
     * Get the parts of the score of a position: one for each city with pieces, one for each fever, and one for the events.
     *
     * @param  array<string, float>|null  $cardWeights  How much of the danger in each city is left for what is known of its infection card. Null looks only at the pile that has it.
     * @param  array<int, list<int>>  $apart  By seat, those with whom a meeting to hand over a card counts for nothing.
     * @return array<string, float>
     */
    public function of(GameState $state, ?array $cardWeights = null, array $apart = []): array
    {
        $toStation = $this->distancesToStation($state->stations);
        // A shuttle flight between two stations is one step.
        $steps = fn (string $from, string $to): int => min($this->distances[$from][$to], $toStation[$from] + 1 + $toStation[$to]);
        $score = [self::EVENTS => 0.0];

        foreach (array_keys($state->pieces) as $cityId) {
            // There are always seats, and the first number is more than any distance.
            $stepsToPawn = min(PHP_INT_MAX, ...array_map(fn (SeatState $seat) => $steps($seat->cityId, $cityId), $state->seats));
            $score[$cityId] = -$this->danger($state, $cityId, $cardWeights[$cityId] ?? $this->cardWeight($state, $cityId)) * (1 - self::NEARNESS / (1 + $stepsToPawn));
        }

        $hands = [];

        foreach ($state->seats as $seat => $holder) {
            $events = [...Event::among($holder->cards), ...array_filter([$holder->storedEvent])];
            $score[self::EVENTS] += self::EVENT * count($events);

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
                    fn (int $seat) => $this->closeness($state, $seat, $handsOfFever, $apart[$seat] ?? [], $toStation[$state->seats[$seat]->cityId], $steps),
                    array_keys($state->seats),
                ));
        }

        return $score;
    }

    /**
     * Get the part of the score that has grown most, as a reason. Null when none has.
     *
     * @param  array<string, float>  $before  The parts of the score.
     * @param  array<string, float>  $after
     */
    public function biggestGain(array $before, array $after): ?Reason
    {
        $gains = [];

        foreach (array_keys($before + $after) as $part) {
            $gains[$part] = ($after[$part] ?? 0) - ($before[$part] ?? 0);
        }

        $gain = max([0, ...$gains]);
        $part = $gain > self::TOLERANCE ? array_search($gain, $gains, true) : false;

        return match (true) {
            $part === false => null,
            $part === self::EVENTS => new Reason(ReasonKind::Event),
            isset($this->map->cities[$part]) => new Reason(ReasonKind::Danger, cityId: $part),
            default => new Reason(ReasonKind::Cure, fever: Fever::from($part)),
        };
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
    private function danger(GameState $state, string $cityId, float $cardWeight): float
    {
        $danger = 0.0;

        foreach ($state->pieces[$cityId] as $fever => $pieces) {
            $isProtected = $pieces === Rules::PIECES_PER_CITY && $this->roles->isProtected($state, $cityId, Fever::from($fever));
            $danger += self::DANGER[$pieces] * ($isProtected ? self::DANGER_WHEN_PROTECTED : 1);
        }

        return $danger * $cardWeight;
    }

    private function cardWeight(GameState $state, string $cityId): float
    {
        return match (true) {
            in_array($cityId, $state->infectionDiscard, true) => self::DANGER_WHEN_DISCARDED,
            in_array($cityId, $state->infectionDeck, true) => 1,
            default => self::DANGER_WHEN_REMOVED,
        };
    }

    /**
     * Get how close the seat is to a cure for the fever that the cards belong to.
     *
     * @param  array<int, non-empty-list<string>>  $hands  The cards of the fever, by seat.
     * @param  list<int>  $apart  The seats that hand over nothing to it.
     * @param  callable(string, string): int  $steps  The way between two cities.
     */
    private function closeness(GameState $state, int $seat, array $hands, array $apart, int $stepsToStation, callable $steps): float
    {
        $needed = $this->roles->cardsForCure($state, $seat);
        $held = min($needed, count($hands[$seat] ?? []));
        $closeness = self::CLOSEST_HAND * $held ** 2 / $needed;

        if ($held === $needed) {
            return $closeness + self::READY - self::STEP_TO_STATION * $stepsToStation;
        }

        $cityId = $state->seats[$seat]->cityId;
        $stepsToCard = [];

        foreach (array_diff_key($hands, array_flip([$seat, ...$apart])) as $giver => $cards) {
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
