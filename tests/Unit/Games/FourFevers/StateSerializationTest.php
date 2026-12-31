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
use App\Games\FourFevers\Phase;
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
    'known layers' => [fn (GameState $state) => $state->with(knownLayers: [1, 9])],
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

test('R4.3 without its secrets, a position does not tell the seed or the order of the decks', function () {
    $state = ($this->asked)();
    $shuffled = $state->with(
        seed: 'beta',
        playerDeck: array_reverse($state->playerDeck),
        infectionDeck: array_reverse($state->infectionDeck),
    );
    $seen = $state->withoutSecrets();

    expect($seen->toArray())->toBe($shuffled->withoutSecrets()->toArray())
        ->and($seen->seed)->toBe('')
        ->and($seen->playerDeck)->toEqualCanonicalizing($state->playerDeck)
        ->and($seen->infectionDeck)->toEqualCanonicalizing($state->infectionDeck)
        ->and($seen->with(seed: $state->seed, playerDeck: $state->playerDeck, infectionDeck: $state->infectionDeck))->toEqual($state);
});

test('R12.5 a Forecast that waits keeps its six cards on top, and hides the order of the rest', function () {
    $deck = ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'porto', 'busan', 'athens'];
    $state = ($this->asked)()->with(question: null, infectionDeck: $deck);

    expect($state->with(forecastSeat: 1)->withoutSecrets()->infectionDeck)->toBe(['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'athens', 'busan', 'porto'])
        ->and($state->withoutSecrets()->infectionDeck)->toBe(['athens', 'busan', 'cebu', 'dakar', 'denver', 'havana', 'porto', 'riga', 'tunis']);
});

test('R4.1 R6.3 R12.5 R13.4 the seat to act is the one asked, then the one with a Forecast, then the one over the hand limit, then the active one', function (array $changes, int $seat) {
    $full = ['riga', 'porto', 'tunis', 'accra', 'dakar', 'cebu', 'busan', 'hanoi'];
    $state = $this->engine->start(4, Difficulty::Standard, 'alpha')->state->with(...['activeSeat' => 0, ...$changes]);

    expect($state->withSeat(1, cards: $full)->seatToAct())->toBe($seat);
})->with([
    'asked' => [['question' => new Question(0, 3, new ShareKnowledge('goteborg', 0, 3)), 'forecastSeat' => 2], 3],
    'a Forecast' => [['forecastSeat' => 2], 2],
    'over the hand limit' => [[], 1],
    'active, since an epidemic comes before the hand limit' => [['phase' => Phase::Intensify], 0],
]);

test('R13.1 in every position of a match that is not over, the seat to act has a legal action', function (int $match) {
    foreach (array_column(MatchFixture::random($match), 'state') as $state) {
        expect($this->engine->legalActions($state, $state->seatToAct()) === [])->toBe($state->isOver());
    }
})->with(range(1, 20));

test('R5.6 R13.1 every seat has the same list of actions when the keys of the saved position come back in the order of MySQL', function (int $match) {
    // MySQL puts the shorter keys of a JSON object first, and those of one length in the order of their bytes.
    $asMySql = function (array $data) use (&$asMySql): array {
        if (! array_is_list($data)) {
            uksort($data, fn (string $one, string $other) => [strlen($one), $one] <=> [strlen($other), $other]);
        }

        return array_map(fn (mixed $value) => is_array($value) ? $asMySql($value) : $value, $data);
    };

    foreach (array_column(MatchFixture::random($match), 'state') as $state) {
        $stored = GameState::fromArray($asMySql($state->toArray()));

        foreach (array_keys($state->seats) as $seat) {
            expect($this->engine->personActions($stored, $seat))->toEqual($this->engine->personActions($state, $seat));
        }
    }
})->with([1, 2, 3]);

test('R7.3 a position that was saved without the known layers has none', function () {
    $saved = ($this->asked)()->toArray();
    unset($saved['knownLayers']);

    expect(GameState::fromArray($saved)->knownLayers)->toBe([]);
});

test('R4.3 R7.3 R12.5 two decks that differ only in what nobody knows look the same, and the known layers stay in their places', function (?int $forecastSeat, array $knownLayers, array $one, array $other, array $expected) {
    $see = fn (array $deck): GameState => ($this->asked)()->with(question: null, forecastSeat: $forecastSeat, knownLayers: $knownLayers, infectionDeck: $deck)->withoutSecrets();

    expect($see($one))->toEqual($see($other))
        ->and($see($one)->infectionDeck)->toBe($expected)
        ->and($see($one)->knownLayers)->toBe($knownLayers)
        // To look twice shows no more and no less.
        ->and($see($one)->withoutSecrets())->toEqual($see($one));
})->with([
    'without a Forecast' => [
        null,
        [2, 6],
        ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'porto', 'busan', 'perth', 'athens', 'accra'],
        ['denver', 'riga', 'busan', 'porto', 'dakar', 'havana', 'cebu', 'tunis', 'accra', 'perth', 'athens'],
        ['denver', 'riga', 'busan', 'cebu', 'dakar', 'havana', 'porto', 'tunis', 'accra', 'athens', 'perth'],
    ],
    'with a Forecast whose six cards end in the middle of a layer' => [
        1,
        // Three cards of the second layer are left below the six.
        [4, 5],
        ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'porto', 'busan', 'perth', 'athens', 'accra'],
        ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'perth', 'porto', 'busan', 'accra', 'athens'],
        ['riga', 'denver', 'tunis', 'cebu', 'havana', 'dakar', 'busan', 'perth', 'porto', 'accra', 'athens'],
    ],
]);
