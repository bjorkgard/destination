<?php

use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\GuidedMatch;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\Simulation\PositionCheck;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

function guidedMatch(): GuidedMatch
{
    return new GuidedMatch(MatchFixture::engine());
}

/**
 * @return list<Transition> Every action of the script, also those of the bots.
 */
function guidedTransitions(): array
{
    return array_merge(...array_column(guidedMatch()->play(), 'transitions'));
}

/**
 * @return GameState The position that the person's first action of the class is chosen in.
 */
function guidedPositionBefore(string $action): GameState
{
    $position = guidedMatch()->start();

    foreach (guidedMatch()->play() as $step) {
        if ($step['action'] instanceof $action) {
            return $position;
        }

        $position = array_last($step['transitions'])->state;
    }

    throw new LogicException("The script has no {$action}.");
}

it('plays to its end with every card and piece in its place', function () {
    $check = new PositionCheck(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json'));
    $check->follow(new Transition(guidedMatch()->start()));

    $transitions = guidedTransitions();
    array_walk($transitions, $check->follow(...));

    expect($transitions)->toHaveCount(23)
        ->and(array_last($transitions)->state)
        ->activeSeat->toBe(0)
        ->isOver()->toBeFalse();
});

it('starts with 56 player cards, three of them epidemics, and 48 infection cards, none of the others twice', function () {
    $start = guidedMatch()->start();

    $playerCards = [...$start->playerDeck, ...$start->playerDiscard, ...array_merge(...array_column($start->seats, 'cards'))];
    $infectionCards = [...$start->infectionDeck, ...$start->infectionDiscard];

    expect($playerCards)->toHaveCount(56)
        ->and(array_count_values($playerCards))->toHaveCount(54)->toHaveKey(Rules::EPIDEMIC_CARD, 3)
        ->and($infectionCards)->toHaveCount(48)
        ->and(array_unique($infectionCards))->toHaveCount(48);
});

it('has one outbreak, in Havana, that reaches three cities', function () {
    $events = array_merge(...array_column(guidedTransitions(), 'events'));

    $outbreaks = array_values(array_filter($events, fn (GameEvent $event) => $event->type === 'outbreak'));

    expect($outbreaks)->toHaveCount(1)
        ->and($outbreaks[0]->data)->toMatchArray(['cityId' => 'havana', 'number' => 1, 'infected' => ['halifax', 'houston', 'panama-city']]);
});

it('leaves one card to ask for and one way to find the cure', function (string $action) {
    expect(MatchFixture::legal(guidedPositionBefore($action), $action))->toHaveCount(1);
})->with([ShareKnowledge::class, FindCure::class]);

it('ends with Glass cured but not eradicated', function () {
    $end = array_last(guidedTransitions())->state;

    expect($end->cured)->toBe([Fever::Glass])
        ->and($end->isEradicated(Fever::Glass))->toBeFalse();
});
