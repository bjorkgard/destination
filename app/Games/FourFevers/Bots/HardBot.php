<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Map\WorldMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;
use Random\Randomizer;

/**
 * Plans the rest of its turn with the score that a normal bot gives one action. After each action it goes on from the best
 * positions only, and then it takes the first step of the plan with the highest score on the way. It plans again before
 * the next step. It weighs each city by how likely its infection card is to come soon, from what everyone knows of the deck.
 *
 * Questions, the order of a Forecast and the pauses are left to the easy bot.
 */
final class HardBot implements Bot, GivesReasons
{
    // These numbers were set by trial.

    /** From how many positions the plan goes on after each action. */
    private const int POSITIONS_FOLLOWED = 3;

    /** The most positions that one choice gives a score. With a limit on the time, the same seed would play different matches. */
    private const int MAX_POSITIONS = 600;

    /** The share of the danger in a city that is left when its infection card cannot come soon, and what is added when it must. */
    private const float DANGER_WITHOUT_CARD = 0.4;

    private const float DANGER_OF_CARD = 1.5;

    /** How many infection steps ahead count as soon. */
    private const int STEPS_AHEAD = 2;

    /** How many positions got a score in the last choice, its reason included. */
    public private(set) int $positionsScored = 0;

    private Engine $engine;

    private TeamScore $score;

    private EasyBot $easyBot;

    /** @var array{GameState, int, Action, Reason|null}|null The last choice of a plan, with the reason for it. */
    private ?array $chosen = null;

    public function __construct(#[WorldMap] private CityMap $map)
    {
        $this->engine = new Engine($map);
        $this->score = new TeamScore($map);
        $this->easyBot = new EasyBot($map);
    }

    public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
    {
        $this->positionsScored = 0;
        $this->chosen = null;
        $isOverHandLimit = $seen->seatOverHandLimit() !== null;

        if ($seen->question !== null || $seen->forecastSeat !== null || (! $isOverHandLimit && $seen->phase !== Phase::Actions)) {
            return $this->easyBot->choose($seen, $seat, $legalActions, $random);
        }

        [$action, $reason] = $isOverHandLimit
            ? $this->wayToLimit($seen, $seat, $legalActions, $refusingSeats)
            // The last legal action is to stop.
            : $this->firstStep($seen, $seat, $legalActions, $refusingSeats) ?? [array_last($legalActions), null];
        $this->chosen = [$seen, $seat, $action, $reason];

        return $action;
    }

    /**
     * The reason comes from the search that found the plan, so only the action that was chosen last has one.
     */
    public function reasonFor(GameState $seen, int $seat, Action $action): ?Reason
    {
        return TeamActions::reasonFor($action, function () use ($seen, $seat, $action): ?Reason {
            [$chosenIn, $chosenBy, $chosenAction, $reason] = $this->chosen ?? [null, null, null, null];

            return $chosenAction !== null && $chosenBy === $seat && Engine::isSame($chosenAction, $action) && $chosenIn->toArray() === $seen->toArray() ? $reason : null;
        });
    }

    /**
     * Get the first step of the best plan for the rest of the turn, and the reason for the step. Null when none is better than to stop.
     *
     * @param  list<Action>  $legalActions
     * @param  list<int>  $refusingSeats
     * @return array{Action, Reason|null}|null
     */
    private function firstStep(GameState $seen, int $seat, array $legalActions, array $refusingSeats): ?array
    {
        // No action of a turn moves an infection card.
        $cardWeights = $this->cardWeights($seen);
        $apart = $this->apart($seat, $refusingSeats);
        $before = $this->score($seen, $cardWeights, $apart);

        $highest = array_sum($before);
        $best = null;
        $reached = [self::keyOf($seen) => true];
        $followed = [[$seen, null, $highest]];

        while ($followed !== []) {
            $next = [];

            foreach ($followed as [$state, $firstStep]) {
                $actions = $firstStep === null ? $legalActions : $this->engine->legalActions($state, $seat);

                foreach ($this->worthTrying($state, $seat, $actions, $refusingSeats) as $action) {
                    $after = $this->engine->outcomeOf($state, $seat, $action);
                    $key = self::keyOf($after);

                    if (isset($reached[$key])) {
                        continue;
                    }

                    $reached[$key] = true;
                    $parts = $this->score($after, $cardWeights, $apart);
                    $total = array_sum($parts);

                    if ($after->isWon() || $total > $highest + TeamScore::TOLERANCE) {
                        $highest = $total;
                        $best = [$firstStep ?? [$action, $parts], $parts, $after];
                    }

                    if ($after->isWon() || $this->positionsScored === self::MAX_POSITIONS) {
                        break 3;
                    }

                    if ($after->phase === Phase::Actions && $after->seatOverHandLimit() === null) {
                        $next[] = [$after, $firstStep ?? [$action, $parts], $total];
                    }
                }
            }

            usort($next, fn (array $one, array $other): int => $other[2] <=> $one[2]);
            $followed = array_slice($next, 0, self::POSITIONS_FOLLOWED);
        }

        if ($best === null) {
            return null;
        }

        [[$action, $partsAfterStep], $partsAtEnd, $end] = $best;

        return [$action, $this->reasonForStep($action, $before, $partsAfterStep, $partsAtEnd, $end->seats[$seat]->storedEvent)];
    }

    /**
     * Get what the step itself helps most, or what the whole plan does when the step is only the way there or helps nothing alone.
     *
     * @param  array<string, float>  $before  The parts of the score.
     * @param  array<string, float>  $afterStep
     * @param  array<string, float>  $atEnd
     * @param  Event|null  $storedAtEnd  The event on the role card of the seat at the end of the plan.
     */
    private function reasonForStep(Action $action, array $before, array $afterStep, array $atEnd, ?Event $storedAtEnd): ?Reason
    {
        $isWayThere = $action instanceof Move || ($action instanceof PlayEvent && $action->event === Event::Airlift);

        if ($action instanceof FetchEvent && $action->event !== $storedAtEnd) {
            // The plan plays the event, so what it saves is another one.
            $isWayThere = true;
            $atEnd[TeamScore::EVENTS] = $before[TeamScore::EVENTS];
        }

        return ($isWayThere ? null : $this->score->biggestGain($before, $afterStep)) ?? $this->score->biggestGain($before, $atEnd);
    }

    /**
     * Get the best single way to come closer to the hand limit, and the reason for it.
     *
     * @param  non-empty-list<Action>  $legalActions  A hand over the limit has few ways out, so MAX_POSITIONS is not checked here.
     * @param  list<int>  $refusingSeats
     * @return array{Action, Reason|null}
     */
    private function wayToLimit(GameState $seen, int $seat, array $legalActions, array $refusingSeats): array
    {
        $apart = $this->apart($seat, $refusingSeats);
        $highest = -INF;
        $best = [array_last($legalActions), []];

        foreach (TeamActions::toLimit($legalActions) as $action) {
            $after = $this->engine->outcomeOf($seen, $seat, $action);
            // An event can take an infection card out of the match.
            $parts = $this->score($after, $this->cardWeights($after), $apart);

            if (array_sum($parts) > $highest + TeamScore::TOLERANCE) {
                $highest = array_sum($parts);
                $best = [$action, $parts];
            }
        }

        return [$best[0], $this->score->biggestGain($this->score($seen, $this->cardWeights($seen), $apart), $best[1])];
    }

    /**
     * @param  array<string, float>  $cardWeights
     * @param  array<int, list<int>>  $apart
     * @return array<string, float>
     */
    private function score(GameState $state, array $cardWeights, array $apart): array
    {
        $this->positionsScored++;

        return $this->score->of($state, $cardWeights, $apart);
    }

    /**
     * No card passes between the seat and those who have said no. Otherwise it could walk back to one of them to ask again.
     *
     * @param  list<int>  $refusingSeats
     * @return array<int, list<int>>
     */
    private function apart(int $seat, array $refusingSeats): array
    {
        return [$seat => $refusingSeats] + array_fill_keys($refusingSeats, [$seat]);
    }

    /**
     * Leave out what asks someone who has said no, and the flights and grants to cities where nothing waits. There is one for
     * nearly every city.
     *
     * @param  list<Action>  $actions
     * @param  list<int>  $refusingSeats
     * @return list<Action>
     */
    private function worthTrying(GameState $state, int $seat, array $actions, array $refusingSeats): array
    {
        $pawns = array_column($state->seats, 'cityId');
        $goals = array_flip([
            ...$pawns,
            ...$state->stations,
            ...array_merge(...array_column($state->seats, 'cards')),
            ...array_keys(array_filter($state->pieces, fn (array $pieces) => array_any($pieces, fn (int $count) => $count >= 2))),
        ]);

        return array_values(array_filter(TeamActions::ofTurn($actions), fn (Action $action) => match (true) {
            in_array(Engine::questionFor($seat, $action)?->askedSeat, $refusingSeats, true) => false,
            $action instanceof Move && in_array($action->kind, [MoveKind::CharterFlight, MoveKind::StationFlight], true),
            $action instanceof PlayEvent && $action->event === Event::Airlift => isset($goals[$action->cityId]),
            $action instanceof PlayEvent && $action->event === Event::GovernmentGrant => in_array($action->cityId, $pawns, true),
            default => true,
        }));
    }

    /**
     * Get how much of the danger in every city is left for how likely its infection card is to come soon.
     *
     * @return array<string, float>
     */
    private function cardWeights(GameState $state): array
    {
        $soon = self::STEPS_AHEAD * $state->infectionRate();
        $chances = [];
        $deck = $state->infectionDeck;
        $turned = $soon;

        // Each card of a layer is as likely as the others, and so is each one below the known layers.
        foreach ([...$state->knownLayers, count($deck)] as $layer) {
            $cards = array_splice($deck, 0, $layer);
            $chances += array_fill_keys($cards, min(1, $turned / max(1, count($cards))));
            $turned = max(0, $turned - count($cards));
        }

        // An epidemic puts the discard pile on top, together with one card from the bottom.
        $epidemics = count(array_keys($state->playerDeck, Rules::EPIDEMIC_CARD, true));
        $epidemicSoon = min(1, $epidemics * self::STEPS_AHEAD * Rules::CARDS_PER_DRAW / max(1, count($state->playerDeck)));
        $chances += array_fill_keys($state->infectionDiscard, $epidemicSoon * min(1, $soon / (count($state->infectionDiscard) + 1)));

        $weights = [];

        foreach (array_keys($this->map->cities) as $cityId) {
            // A card that is out of the match never comes.
            $weights[$cityId] = self::DANGER_WITHOUT_CARD + self::DANGER_OF_CARD * ($chances[$cityId] ?? 0);
        }

        return $weights;
    }

    /**
     * Get a key that two positions share when the turn has come to the same place in two ways.
     */
    private static function keyOf(GameState $state): string
    {
        $sorted = function (array $values): array {
            sort($values);

            return $values;
        };

        return serialize([
            $state->actionsLeft,
            $state->isStationFlightUsed,
            $state->pieces,
            $sorted($state->stations),
            $sorted($state->playerDiscard),
            $sorted(array_column($state->cured, 'value')),
            array_map(fn (SeatState $seat) => [$seat->cityId, $sorted($seat->cards), $seat->storedEvent], $state->seats),
        ]);
    }
}
