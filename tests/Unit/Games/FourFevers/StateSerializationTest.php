<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    $this->readBack = fn (GameState $state): GameState => GameState::fromArray(json_decode(json_encode($state->toArray(), JSON_THROW_ON_ERROR), true, flags: JSON_THROW_ON_ERROR));

    // The position itself is compared, since two exports would both miss a field that is left out. The exports are compared too, since they tell null from 0.
    $this->expectUnchanged = function (GameState $state): void {
        $restored = ($this->readBack)($state);

        expect($restored)->toEqual($state)
            ->and($restored->toArray())->toBe($state->toArray());
    };

    // Seat 0 has asked seat 1 for the card of Göteborg. The roles change nothing in these tests.
    $this->asked = function (): GameState {
        $state = MatchFixture::withRoles($this->engine->start(2, Difficulty::Standard, 'alpha')->state, Role::ContingencyPlanner, Role::Scientist)
            ->with(activeSeat: 0)
            ->withSeat(0, cards: ['riga'])
            ->withSeat(1, cards: ['goteborg', 'airlift']);

        return $this->engine->apply($state, 0, new ShareKnowledge('goteborg', 1, 0))->state;
    };
});

test('R1.1 every position of a whole match reads back from JSON unchanged', function (int|string $match) {
    foreach ($match === 'won' ? MatchFixture::won() : MatchFixture::random($match) as $transition) {
        ($this->expectUnchanged)($transition->state);
    }
})->with(['won', 1, 2, 3, 4, 5]);

test('R1.4 R5.9 R13.4 a position with a loss or cured fevers reads back from JSON unchanged', function (Closure $change) {
    ($this->expectUnchanged)($change(($this->asked)()));
})->with([
    'a lost match' => [fn (GameState $state) => $state->with(question: null, loss: Loss::Pieces)],
    'cured fevers' => [fn (GameState $state) => $state->with(question: null, cured: [Fever::Static, Fever::Ember])],
    'an empty board' => [fn (GameState $state) => $state->with(pieces: [], playerDeck: [], stations: [])->withSeat(0, cards: [])],
]);

test('R13.4 R10.4 R10.5 R10.7 R11.1 R11.10 a position with a question, a Forecast, quiet nights, a used flight or a stored event reads back from JSON unchanged', function (Closure $change) {
    ($this->expectUnchanged)($change(($this->asked)()->with(question: null)));
})->with([
    'a question about a card' => [fn (GameState $state) => $state->with(question: new Question(0, 1, new ShareKnowledge('goteborg', 1, 0)))],
    'a question about a move' => [fn (GameState $state) => $state->with(question: new Question(1, 0, new Move(MoveKind::DirectFlight, 'riga', pawn: 0)))],
    'a question about an Airlift' => [fn (GameState $state) => $state->with(question: new Question(1, 0, new PlayEvent(Event::Airlift, pawn: 0, cityId: 'riga')))],
    'a Forecast that waits' => [fn (GameState $state) => $state->with(forecastSeat: 0)],
    'quiet nights' => [fn (GameState $state) => $state->with(quietNights: 2)],
    'a used flight' => [fn (GameState $state) => $state->with(isStationFlightUsed: true)],
    'a stored event' => [fn (GameState $state) => $state->withSeat(0, storedEvent: Event::OneQuietNight)],
]);

test('R13.4 a question that was read back is answered once, by the player who was asked', function () {
    $state = ($this->readBack)(($this->asked)());

    expect($this->engine->legalActions($state, 0))->toBe([])
        ->and($this->engine->legalActions($state, 1))->toEqual([new Answer(true), new Answer(false)])
        ->and(fn () => $this->engine->apply($state, 0, new Answer(true)))->toThrow(IllegalAction::class);

    $shared = $this->engine->apply($state, 1, new Answer(true))->state;

    expect(array_column($shared->seats, 'cards'))->toBe([['riga', 'goteborg'], ['airlift']])
        ->and($shared->actionsLeft)->toBe(3)
        ->and(fn () => $this->engine->apply($shared, 1, new Answer(true)))->toThrow(IllegalAction::class);
});

test('R4.1 a match goes on in the same way from a position that was read back', function () {
    // The seat that must act takes its last legal action each time, and that is never an event, so the decks and the reshuffles of the epidemics are used too.
    $original = $this->engine->start(2, Difficulty::Heroic, 'alpha')->state;
    $restored = ($this->readBack)($original);
    $reshuffles = 0;

    while ($original->loss === null) {
        $lastActions = array_map(fn (int $seat) => array_last($this->engine->legalActions($original, $seat)), [0, 1]);
        $seat = array_find_key($lastActions, fn (?Action $action) => $action !== null && ! $action instanceof PlayEvent);
        $action = $lastActions[$seat];

        $expected = $this->engine->apply($original, $seat, $action);
        $actual = $this->engine->apply($restored, $seat, $action);

        expect($actual)->toEqual($expected);

        $reshuffles += count(array_keys(array_column($expected->events, 'type'), 'infection_shuffled', true));
        $original = $expected->state;
        $restored = ($this->readBack)($actual->state);
    }

    expect($reshuffles)->toBeGreaterThan(0);
});
