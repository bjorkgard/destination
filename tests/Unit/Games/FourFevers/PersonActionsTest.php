<?php

use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    // Seat 0 is the person, and seat 1 has the turn.
    $this->position = fn (array $cards = [], mixed ...$changes): GameState => MatchFixture::position([
        [Role::Scientist, 'goteborg', $cards],
        [Role::OperationsExpert, 'riga', []],
    ], ...['activeSeat' => 1, ...$changes]);
});

test('R13.3 a person who holds an event that fits can play it on the turn of another, or let that turn go on', function () {
    expect($this->engine->personActions(($this->position)(['one-quiet-night', 'cebu']), 0))
        ->toEqual([new PlayEvent(Event::OneQuietNight), new GoOn]);
});

test('R13.3 a person without an event that fits has nothing to do on the turn of another', function (array $cards, array $changes) {
    expect($this->engine->personActions(($this->position)($cards, ...$changes), 0))->toBe([]);
})->with([
    'no event' => [['cebu'], []],
    'an event that does not fit between Infect and Intensify' => [['one-quiet-night'], ['phase' => Phase::Intensify]],
    'a question to another' => [['one-quiet-night'], ['question' => new Question(0, 1, new ShareKnowledge('riga', 1, 0))]],
    'a Forecast of another' => [['one-quiet-night'], ['forecastSeat' => 1]],
]);

test('R13.1 the seat to act has its legal actions and no other way to go on', function (array $cards, array $changes) {
    $state = ($this->position)($cards, ...$changes);

    expect($this->engine->personActions($state, 0))->toEqual($this->engine->legalActions($state, 0));
})->with([
    'the turn' => [['one-quiet-night'], ['activeSeat' => 0]],
    'a pause of the own turn' => [['one-quiet-night'], ['activeSeat' => 0, 'phase' => Phase::Spread]],
    'a question' => [['one-quiet-night'], ['question' => new Question(1, 0, new ShareKnowledge('riga', 1, 0))]],
    'a hand over the limit on the turn of another' => [['one-quiet-night', 'cebu', 'riga', 'porto', 'tunis', 'accra', 'dakar', 'busan'], ['phase' => Phase::Spread]],
]);

test('R12.5 a waiting Forecast is one action for a person, with the cards as they lie', function () {
    $deck = ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'porto'];

    expect($this->engine->personActions(($this->position)([], forecastSeat: 0, infectionDeck: $deck), 0))
        ->toEqual([new OrderForecast(array_slice($deck, 0, 6))]);
});

test('R13.4 two actions are the same only when every value is', function () {
    $own = new Move(MoveKind::Airlift, 'riga');
    $ofSeatZero = new Move(MoveKind::Airlift, 'riga', pawn: 0);

    expect(Engine::isSame($own, new Move(MoveKind::Airlift, 'riga')))->toBeTrue()
        ->and(Engine::isSame($own, $ofSeatZero))->toBeFalse()
        ->and(Engine::isSame(new Pass, new GoOn))->toBeFalse()
        ->and(Engine::isSame(new Answer(true), new Answer(false)))->toBeFalse()
        ->and(Engine::isSame(new Discard('riga'), new Discard('riga')))->toBeTrue();
});
