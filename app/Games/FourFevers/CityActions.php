<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\State\GameState;

/**
 * Lists and carries out what a player can do in the city where they are (R5.5 to R5.8), and the answer to a question.
 */
final readonly class CityActions
{
    public function __construct(private CityMap $map) {}

    /**
     * @return list<Action>
     */
    public function legalActions(GameState $state, int $seat): array
    {
        return [
            ...$this->stationsToBuild($state, $seat),
            ...array_map(fn (string $fever) => new Treat(Fever::from($fever)), array_keys($state->pieces[$state->seats[$seat]->cityId] ?? [])),
            ...$this->cardsToShare($state, $seat),
            ...$this->curesToFind($state, $seat),
        ];
    }

    public function buildStation(GameState $state, int $seat, BuildStation $action): Transition
    {
        $cityId = $state->seats[$seat]->cityId;

        return new Transition(
            $state->with(stations: [...array_diff($state->stations, [$action->movedFrom]), $cityId])
                ->withDiscarded($seat, [$cityId])
                ->spendAction(),
            [new GameEvent('station_built', [
                'seat' => $seat,
                'cityId' => $cityId,
                'movedFrom' => $action->movedFrom,
                'card' => $cityId,
            ])],
        );
    }

    public function treat(GameState $state, int $seat, Treat $action): Transition
    {
        $cityId = $state->seats[$seat]->cityId;
        $taken = $state->isCured($action->fever) ? $state->pieces[$cityId][$action->fever->value] : 1;

        return $this->withEradication(new Transition(
            $state->withPieces($cityId, $action->fever, -$taken)->spendAction(),
            [new GameEvent('fever_treated', [
                'seat' => $seat,
                'cityId' => $cityId,
                'fever' => $action->fever->value,
                'pieces' => $taken,
            ])],
        ), $action->fever);
    }

    public function askToShare(GameState $state, int $seat, ShareKnowledge $action): Transition
    {
        $state = $state->with(question: $action);

        return new Transition($state, [new GameEvent('share_asked', [
            'seat' => $seat,
            'askedSeat' => $state->askedSeat(),
            'card' => $action->card,
            'giver' => $action->giver,
            'receiver' => $action->receiver,
        ])]);
    }

    public function answer(GameState $state, int $seat, Answer $action): Transition
    {
        $question = $state->question;
        $state = $state->with(question: null);

        if (! $action->isYes) {
            return new Transition($state, [new GameEvent('share_refused', ['seat' => $seat])]);
        }

        return new Transition(
            $state->withSeat($question->giver, cards: array_values(array_diff($state->seats[$question->giver]->cards, [$question->card])))
                ->withSeat($question->receiver, cards: [...$state->seats[$question->receiver]->cards, $question->card])
                ->spendAction(),
            [new GameEvent('card_shared', ['giver' => $question->giver, 'receiver' => $question->receiver, 'card' => $question->card])],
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
            : $this->withEradication($transition, $action->fever);
    }

    /**
     * @return list<BuildStation>
     */
    private function stationsToBuild(GameState $state, int $seat): array
    {
        $cityId = $state->seats[$seat]->cityId;

        if (! in_array($cityId, $state->seats[$seat]->cards, true) || in_array($cityId, $state->stations, true)) {
            return [];
        }

        return array_map(fn (?string $movedFrom) => new BuildStation($movedFrom), $state->stationsLeft() > 0 ? [null] : $state->stations);
    }

    /**
     * @return list<ShareKnowledge>
     */
    private function cardsToShare(GameState $state, int $seat): array
    {
        $cityId = $state->seats[$seat]->cityId;
        $actions = [];

        foreach ($state->seats as $otherSeat => $other) {
            if ($otherSeat === $seat || $other->cityId !== $cityId) {
                continue;
            }

            if (in_array($cityId, $state->seats[$seat]->cards, true)) {
                $actions[] = new ShareKnowledge($cityId, $seat, $otherSeat);
            } elseif (in_array($cityId, $other->cards, true)) {
                $actions[] = new ShareKnowledge($cityId, $otherSeat, $seat);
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

            foreach ($this->choicesOf(Rules::CARDS_FOR_CURE, $cards) as $choice) {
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

    private function withEradication(Transition $transition, Fever $fever): Transition
    {
        return $transition->state->isEradicated($fever)
            ? $transition->then($transition->state, new GameEvent('fever_eradicated', ['fever' => $fever->value]))
            : $transition;
    }
}
