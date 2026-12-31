<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;
use LogicException;

/**
 * Carries out infection cards, with the chain of outbreaks and the loss that each can cause.
 */
final readonly class Spread
{
    public function __construct(
        private CityMap $map,
        private Roles $roles,
    ) {}

    /**
     * Turn the top card of the infection deck, or the bottom one in an epidemic.
     */
    public function turnCard(Transition $transition, bool $epidemic = false): Transition
    {
        $state = $transition->state;
        $deck = $state->infectionDeck;
        $cityId = ($epidemic ? array_pop($deck) : array_shift($deck)) ?? throw new LogicException('The infection deck is empty.');
        $fever = $state->fevers[$this->map->city($cityId)->region->value];

        $before = $state->pieces[$cityId][$fever->value] ?? 0;
        $isEradicated = $state->isEradicated($fever);
        // An eradicated fever has nothing to protect against.
        $isProtected = ! $isEradicated && $this->roles->isProtected($state, $cityId, $fever);
        $needed = $isEradicated || $isProtected ? 0 : min($epidemic ? Rules::PIECES_PER_CITY : 1, Rules::PIECES_PER_CITY - $before);
        $placed = min($needed, $state->piecesLeft($fever));

        $transition = $transition->then(
            $state->with(infectionDeck: $deck, infectionDiscard: [...$state->infectionDiscard, $cityId], knownLayers: $epidemic ? $this->layersWithoutBottomCard($state, count($deck)) : $state->layersBelow(1))
                ->withPieces($cityId, $fever, $placed),
            new GameEvent('city_infected', [
                'cityId' => $cityId,
                'fever' => $fever->value,
                'pieces' => $placed,
                'epidemic' => $epidemic,
                'isProtected' => $isProtected,
            ]),
        );

        if ($placed < $needed) {
            return $this->loseByPieces($transition, $cityId, $fever, $needed - $placed);
        }

        // An epidemic breaks out in any city that had the fever (R7.2), other cards only in a full one (R8.3).
        return ! $isProtected && $before >= ($epidemic ? 1 : Rules::PIECES_PER_CITY)
            ? $this->breakOut($transition, $cityId, $fever)
            : $transition;
    }

    /**
     * Get the known layers when the bottom card is gone. Only when they were the whole deck was it in one of them.
     *
     * @param  int  $cards  How many cards are left in the deck.
     * @return list<int>
     */
    private function layersWithoutBottomCard(GameState $state, int $cards): array
    {
        $layers = $state->knownLayers;

        if (array_sum($layers) > $cards) {
            $layers[] = array_pop($layers) - 1;
        }

        return array_values(array_filter($layers));
    }

    /**
     * Carry out the outbreak of a city and those it causes, in the order they were caused (R12.1).
     */
    private function breakOut(Transition $transition, string $firstCityId, Fever $fever): Transition
    {
        $chain = [$firstCityId];

        for ($index = 0; $index < count($chain); $index++) {
            $cityId = $chain[$index];
            $number = $transition->state->outbreaks + 1;
            $state = $transition->state->with(outbreaks: $number);
            $isLost = $number >= Rules::OUTBREAKS_THAT_LOSE;
            $infected = $waiting = $protected = [];
            $cityWithoutPiece = null;

            // The outbreak that loses the match spreads nothing (R1.3).
            foreach ($isLost ? [] : array_diff($this->linkedCities($cityId), $chain) as $linkedCityId) {
                if ($this->roles->isProtected($state, $linkedCityId, $fever)) {
                    $protected[] = $linkedCityId;
                } elseif (($state->pieces[$linkedCityId][$fever->value] ?? 0) === Rules::PIECES_PER_CITY) {
                    $waiting[] = $linkedCityId;
                } elseif ($state->piecesLeft($fever) === 0) {
                    $cityWithoutPiece = $linkedCityId;

                    break;
                } else {
                    $state = $state->withPieces($linkedCityId, $fever, 1);
                    $infected[] = $linkedCityId;
                }
            }

            array_push($chain, ...$waiting);

            $transition = $transition->then($state, new GameEvent('outbreak', [
                'cityId' => $cityId,
                'fever' => $fever->value,
                'number' => $number,
                'infected' => $infected,
                'waiting' => $waiting,
                'protected' => $protected,
            ]));

            if ($isLost) {
                return $transition->lose(Loss::Outbreaks, ['cityId' => $cityId]);
            }

            if ($cityWithoutPiece !== null) {
                return $this->loseByPieces($transition, $cityWithoutPiece, $fever, 1);
            }
        }

        return $transition;
    }

    /**
     * Get the linked cities in alphabetical order (R12.1). The IDs are the English names in plain letters,
     * and the names themselves would put Göteborg after Guayaquil.
     *
     * @return list<string>
     */
    private function linkedCities(string $cityId): array
    {
        $cityIds = $this->map->neighboursOf($cityId);
        sort($cityIds);

        return $cityIds;
    }

    private function loseByPieces(Transition $transition, string $cityId, Fever $fever, int $missing): Transition
    {
        return $transition->lose(Loss::Pieces, ['cityId' => $cityId, 'fever' => $fever->value, 'missing' => $missing]);
    }
}
