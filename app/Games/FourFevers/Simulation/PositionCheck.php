<?php

namespace App\Games\FourFevers\Simulation;

use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\SeatState;
use App\Games\FourFevers\Transition;
use RuntimeException;

/**
 * Follows one match from its start and refuses a position that breaks the rules, so that a mistake in the engine shows.
 */
final class PositionCheck
{
    /** @var list<string> City cards and events that have not left the match. */
    private array $playerCards;

    /** @var list<string> */
    private array $infectionCards;

    /** @var list<string> The infection discard pile in the position before. */
    private array $infectionDiscard = [];

    /** @var list<list<string>> The cards of each known layer of the infection deck, in any order. The top layer is first. */
    private array $knownLayers = [];

    public function __construct(CityMap $map)
    {
        $this->infectionCards = array_keys($map->cities);
        $this->playerCards = [...$this->infectionCards, ...array_column(Event::cases(), 'value')];
    }

    /**
     * @throws RuntimeException
     */
    public function follow(Transition $transition): void
    {
        // A card may be gone only when the engine said that it left.
        foreach ($transition->events as $event) {
            if ($event->type === 'event_played' && $event->data['leftMatch']) {
                $this->playerCards = array_values(array_diff($this->playerCards, [$event->data['event']]));
            }

            if ($event->type === 'infection_card_removed') {
                $this->infectionCards = array_values(array_diff($this->infectionCards, [$event->data['cityId']]));
            }

            // Followed here card by card, since the engine only counts them.
            $this->knownLayers = array_values(array_filter(match ($event->type) {
                'city_infected' => $this->layersWithout([$event->data['cityId']]),
                'infection_shuffled' => [$this->infectionDiscard, ...$this->knownLayers],
                'forecast_ordered' => [...array_chunk($event->data['cards'], 1), ...$this->layersWithout($event->data['cards'])],
                default => $this->knownLayers,
            }));
        }

        $this->infectionDiscard = $transition->state->infectionDiscard;

        $this->checkCards($transition->state);
        $this->checkBoard($transition->state);
        $this->checkEnd($transition->state);
    }

    private function checkCards(GameState $state): void
    {
        $this->checkEachOnce('R2.2: player cards', $this->playerCards, [
            ...array_diff($state->playerDeck, [Rules::EPIDEMIC_CARD]),
            ...$state->playerDiscard,
            ...array_merge(...array_map(fn (SeatState $seat) => $seat->cards, $state->seats)),
            ...array_filter(array_map(fn (SeatState $seat) => $seat->storedEvent?->value, $state->seats)),
        ]);
        $this->checkEachOnce('R2.3: infection cards', $this->infectionCards, [...$state->infectionDeck, ...$state->infectionDiscard]);

        $this->require($state->infectionDeck !== [], 'The infection deck has no card left.');

        $this->checkLayers($state);

        // Each epidemic moves the infection rate one step (R7.1).
        $epidemics = count(array_keys($state->playerDeck, Rules::EPIDEMIC_CARD, true)) + $state->epidemicsLeft + $state->infectionStep - 1;
        $this->require($epidemics === $state->difficulty->epidemicCards(), "R3.7: {$epidemics} Epidemic cards in the deck, waiting or carried out, instead of {$state->difficulty->epidemicCards()}.");
    }

    /**
     * @param  list<string>  $cards
     * @return list<list<string>>
     */
    private function layersWithout(array $cards): array
    {
        return array_map(fn (array $layer) => array_values(array_diff($layer, $cards)), $this->knownLayers);
    }

    private function checkLayers(GameState $state): void
    {
        $cards = array_sum($state->knownLayers);
        $deck = $state->infectionDeck;
        $this->require($cards <= count($deck), "R7.3: {$cards} cards in the known layers of a deck of ".count($deck).'.');

        $sorted = function (array $layer): array {
            sort($layer);

            return $layer;
        };
        $found = [];

        foreach ($state->knownLayers as $layer) {
            $found[] = $sorted(array_splice($deck, 0, $layer));
        }

        $this->require($found === array_map($sorted, $this->knownLayers), 'R7.3: the known layers do not hold the cards that were put there.');
    }

    /**
     * @param  list<string>  $expected
     * @param  list<string>  $found
     */
    private function checkEachOnce(string $name, array $expected, array $found): void
    {
        $lost = array_diff($expected, $found);
        $tooMany = array_keys(array_filter(
            array_count_values($found),
            fn (int $count, string $card) => $count > 1 || ! in_array($card, $expected, true),
            ARRAY_FILTER_USE_BOTH,
        ));

        $this->require($lost === [], "{$name} lost: ".implode(', ', $lost).'.');
        $this->require($tooMany === [], "{$name} too many: ".implode(', ', $tooMany).'.');
    }

    private function checkBoard(GameState $state): void
    {
        foreach ($state->pieces as $cityId => $fevers) {
            foreach ($fevers as $fever => $pieces) {
                $this->require($pieces >= 0 && $pieces <= Rules::PIECES_PER_CITY, "R8.3: {$cityId} has {$pieces} pieces of {$fever}.");
            }
        }

        foreach (Fever::cases() as $fever) {
            // Counted here, since the engine places pieces by piecesLeft().
            $pieces = array_sum(array_column($state->pieces, $fever->value));
            $this->require($pieces <= Rules::PIECES_PER_FEVER, "R2.4: {$pieces} pieces of {$fever->value} are on the board.");
        }

        $stations = count($state->stations);
        $this->require($stations >= 1 && $stations <= Rules::STATIONS, "R2.4: {$stations} research stations are on the board.");
        $this->require(array_unique($state->stations) === $state->stations, 'R5.5: a city has two research stations.');
    }

    private function checkEnd(GameState $state): void
    {
        $this->require(
            $state->outbreaks < Rules::OUTBREAKS_THAT_LOSE || ($state->outbreaks === Rules::OUTBREAKS_THAT_LOSE && $state->loss !== null),
            "R1.3: {$state->outbreaks} outbreaks, and the loss is ".($state->loss->value ?? 'none').'.',
        );

        // The check counts the cures itself, so that it does not trust the rule that it checks.
        $cured = array_column($state->cured, 'value');
        $isAllCured = count(array_unique($cured)) === count(Fever::cases());
        $this->require($state->isWon() === $isAllCured, 'R1.2: the match counts as '.($state->isWon() ? 'won' : 'not won').' with '.count(array_unique($cured)).' fevers cured.');
        $this->require(! $isAllCured || $state->loss === null, 'R1.2: a match is both won and lost.');
        $this->require(array_unique($cured) === $cured, 'R5.8: a fever was cured twice.');
    }

    private function require(bool $isKept, string $broken): void
    {
        if (! $isKept) {
            throw new RuntimeException($broken);
        }
    }
}
