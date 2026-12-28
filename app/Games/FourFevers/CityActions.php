<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;

/**
 * Lists and carries out what a player can do in the city where they are (R5.5 to R5.8).
 */
final readonly class CityActions
{
    public function __construct(
        private CityMap $map,
        private Roles $roles,
    ) {}

    /**
     * @return list<Action>
     */
    public function legalActions(GameState $state, int $seat): array
    {
        return [
            ...$this->stationsToBuild($state, $seat),
            ...$this->feversToTreat($state, $seat),
            ...$this->cardsToShare($state, $seat),
            ...$this->curesToFind($state, $seat),
        ];
    }

    public function buildStation(GameState $state, int $seat, BuildStation $action): Transition
    {
        $cityId = $state->seats[$seat]->cityId;
        $card = $this->roles->buildsWithoutCard($state, $seat) ? null : $cityId;

        return new Transition(
            $state->withStation($cityId, $action->movedFrom)
                ->withDiscarded($seat, $card === null ? [] : [$card])
                ->spendAction(),
            [new GameEvent('station_built', [
                'seat' => $seat,
                'cityId' => $cityId,
                'movedFrom' => $action->movedFrom,
                'card' => $card,
            ])],
        );
    }

    public function treat(GameState $state, int $seat, Treat $action): Transition
    {
        $cityId = $state->seats[$seat]->cityId;
        $taken = $state->isCured($action->fever) || $this->roles->treatsAll($state, $seat) ? $state->pieces[$cityId][$action->fever->value] : 1;

        return (new Transition(
            $state->withPieces($cityId, $action->fever, -$taken)->spendAction(),
            [new GameEvent('fever_treated', [
                'seat' => $seat,
                'cityId' => $cityId,
                'fever' => $action->fever->value,
                'pieces' => $taken,
            ])],
        ))->withEradication($action->fever);
    }

    /**
     * Hand over the card, after a yes.
     */
    public function share(GameState $state, ShareKnowledge $action): Transition
    {
        return new Transition(
            $state->withSeat($action->giver, cards: array_values(array_diff($state->seats[$action->giver]->cards, [$action->card])))
                ->withSeat($action->receiver, cards: [...$state->seats[$action->receiver]->cards, $action->card])
                ->spendAction(),
            [new GameEvent('card_shared', ['giver' => $action->giver, 'receiver' => $action->receiver, 'card' => $action->card])],
        );
    }

    public function findCure(GameState $state, int $seat, FindCure $action): Transition
    {
        $transition = new Transition(
            $state->with(cured: [...$state->cured, $action->fever])
                ->withDiscarded($seat, $action->cards)
                ->spendAction(),
            [new GameEvent('cure_found', ['seat' => $seat, 'fever' => $action->fever->value, 'cards' => $action->cards])],
        );

        // The fourth cure wins before anything else happens (R1.2).
        return $transition->state->isWon()
            ? $transition->then($transition->state, new GameEvent('match_won', ['seat' => $seat, 'fever' => $action->fever->value]))
            : $transition->withEradication($action->fever);
    }

    /**
     * @return list<BuildStation>
     */
    private function stationsToBuild(GameState $state, int $seat): array
    {
        $cityId = $state->seats[$seat]->cityId;

        $canPay = $this->roles->buildsWithoutCard($state, $seat) || in_array($cityId, $state->seats[$seat]->cards, true);

        if (! $canPay || in_array($cityId, $state->stations, true)) {
            return [];
        }

        return array_map(fn (?string $movedFrom) => new BuildStation($movedFrom), $state->stationsToMove());
    }

    /**
     * In a fixed order, never that of the pieces: MySQL stores the keys of an object in an order of its own.
     *
     * @return list<Treat>
     */
    private function feversToTreat(GameState $state, int $seat): array
    {
        $pieces = $state->pieces[$state->seats[$seat]->cityId] ?? [];

        return array_map(
            fn (Fever $fever) => new Treat($fever),
            array_values(array_filter(Fever::cases(), fn (Fever $fever) => isset($pieces[$fever->value]))),
        );
    }

    /**
     * @return list<ShareKnowledge>
     */
    private function cardsToShare(GameState $state, int $seat): array
    {
        $actions = [];

        foreach ($state->seats as $otherSeat => $other) {
            if ($otherSeat === $seat || $other->cityId !== $state->seats[$seat]->cityId) {
                continue;
            }

            foreach ($this->roles->cardsToGive($state, $seat) as $card) {
                $actions[] = new ShareKnowledge($card, $seat, $otherSeat);
            }

            foreach ($this->roles->cardsToGive($state, $otherSeat) as $card) {
                $actions[] = new ShareKnowledge($card, $otherSeat, $seat);
            }
        }

        return $actions;
    }

    /**
     * @return list<FindCure>
     */
    private function curesToFind(GameState $state, int $seat): array
    {
        if (! in_array($state->seats[$seat]->cityId, $state->stations, true)) {
            return [];
        }

        $cardsByFever = [];

        foreach ($state->seats[$seat]->cards as $card) {
            if (isset($this->map->cities[$card])) {
                $cardsByFever[$state->fevers[$this->map->city($card)->region->value]->value][] = $card;
            }
        }

        $actions = [];

        foreach ($cardsByFever as $value => $cards) {
            $fever = Fever::from($value);

            if ($state->isCured($fever)) {
                continue;
            }

            foreach ($this->choicesOf($this->roles->cardsForCure($state, $seat), $cards) as $choice) {
                $actions[] = new FindCure($fever, $choice);
            }
        }

        return $actions;
    }

    /**
     * Get every way to choose so many of the cards. The first cards in the hand are in the first choice.
     *
     * @param  list<string>  $cards
     * @return list<list<string>>
     */
    private function choicesOf(int $count, array $cards): array
    {
        if ($count === 0) {
            return [[]];
        }

        $choices = [];

        foreach ($cards as $index => $card) {
            foreach ($this->choicesOf($count - 1, array_slice($cards, $index + 1)) as $others) {
                $choices[] = [$card, ...$others];
            }
        }

        return $choices;
    }
}
