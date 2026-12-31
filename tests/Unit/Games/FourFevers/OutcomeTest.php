<?php

use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\OrderForecast;
use Tests\Unit\Games\FourFevers\MatchFixture;

test('R13.4 the outcome of a legal action is the position after it, with a yes to any question', function () {
    $engine = MatchFixture::engine();
    $compared = [];

    foreach (array_merge(...array_map(MatchFixture::random(...), [1, 2, 3, 4])) as $index => $transition) {
        $state = $transition->state;

        // One position in six is enough.
        if ($state->isOver() || $index % 6 !== 0) {
            continue;
        }

        $seat = $state->seatToAct();

        foreach ($engine->legalActions($state, $seat) as $place => $action) {
            // The orders of a Forecast are 720 of one kind.
            if ($action instanceof OrderForecast && $place % 100 !== 0) {
                continue;
            }

            $applied = $engine->apply($state, $seat, $action)->state;
            $isAsked = $applied->question !== null;
            $expected = $isAsked ? $engine->apply($applied, $applied->question->askedSeat, new Answer(true))->state : $applied;

            expect($engine->outcomeOf($state, $seat, $action))->toEqual($expected);
            $compared[$isAsked ? 'asked' : 'at once'] = true;
        }
    }

    expect($compared)->toHaveKeys(['asked', 'at once']);
});
