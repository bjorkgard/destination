<?php

use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    // Seat 1 of three has the turn in Göteborg, with the five cards for Glass. The roles change nothing in these tests.
    $this->position = fn (array $cured, mixed ...$changes): GameState => MatchFixture::withRoles($this->engine->start(3, Difficulty::Standard, 'alpha')->state, Role::ContingencyPlanner, Role::QuarantineSpecialist, Role::OperationsExpert)
        ->with(...[
            'activeSeat' => 1,
            'fevers' => [
                'americas' => Fever::Ember,
                'europe' => Fever::Glass,
                'africa-and-the-gulf' => Fever::Moss,
                'asia-and-the-pacific' => Fever::Static,
            ],
            'pieces' => ['goteborg' => ['glass' => 1, 'moss' => 2]],
            'cured' => $cured,
            ...$changes,
        ])
        ->withSeat(1, cards: ['athens', 'dublin', 'porto', 'prague', 'riga', 'goteborg']);

    $this->cure = fn (GameState $state): Transition => $this->engine->apply($state, 1, new FindCure(Fever::Glass, ['athens', 'dublin', 'porto', 'prague', 'riga']));
});

test('R1.2 the fourth cure wins the match before anything else happens', function (array $changes) {
    $transition = ($this->cure)(($this->position)([Fever::Moss, Fever::Ember, Fever::Static], ...$changes));

    expect($transition->events)->toEqual([
        new GameEvent('cure_found', ['seat' => 1, 'fever' => 'glass', 'cards' => ['athens', 'dublin', 'porto', 'prague', 'riga']]),
        new GameEvent('match_won', ['seat' => 1, 'fever' => 'glass']),
    ]);
    expect($transition->state->isWon())->toBeTrue()
        ->and($transition->state->loss)->toBeNull()
        ->and($transition->state->cured)->toBe([Fever::Moss, Fever::Ember, Fever::Static, Fever::Glass]);
})->with([
    'with pieces on the board' => [[]],
    'with no piece of the last fever' => [['pieces' => []]],
    'as the fourth action' => [['actionsLeft' => 1]],
    'with an empty player deck' => [['playerDeck' => [], 'actionsLeft' => 1]],
]);

test('R1.2 three cures do not win', function () {
    $transition = ($this->cure)(($this->position)([Fever::Moss, Fever::Ember]));

    expect(array_column($transition->events, 'type'))->toBe(['cure_found'])
        ->and($transition->state->isWon())->toBeFalse()
        ->and($this->engine->legalActions($transition->state, 1))->toContainEqual(new Pass);
});

test('R1.1 R1.2 after a win no seat has a legal action, and every action is refused', function (int $actionsLeft) {
    $state = ($this->cure)(($this->position)([Fever::Moss, Fever::Ember, Fever::Static], actionsLeft: $actionsLeft))->state;

    foreach ([0, 1, 2] as $seat) {
        expect($this->engine->legalActions($state, $seat))->toBe([]);

        foreach ([new Pass, new GoOn, new Move(MoveKind::DriveOrFerry, 'rotterdam'), new Treat(Fever::Glass), new Answer(true), new Discard('goteborg')] as $action) {
            expect(fn () => $this->engine->apply($state, $seat, $action))->toThrow(IllegalAction::class, "seat {$seat}");
        }
    }
})->with(['with actions left' => 4, 'as the fourth action' => 1]);

test('R1.1 a whole match can be won, with an epidemic on the way', function () {
    $transitions = MatchFixture::won();
    $events = array_merge(...array_column($transitions, 'events'));
    $types = array_count_values(array_column($events, 'type'));

    expect(array_first($events)->type)->toBe('game_started')
        ->and(array_last($events))->toEqual(new GameEvent('match_won', ['seat' => 0, 'fever' => array_last(array_last($transitions)->state->cured)->value]))
        ->and($types['cure_found'])->toBe(4)
        ->and($types['rate_increased'])->toBe(1)
        ->and($types['match_won'])->toBe(1)
        ->and($types)->not->toHaveKey('match_lost')
        ->and(array_last($transitions)->state->isWon())->toBeTrue();
});

test('R1.1 a whole match that is played in the same way is lost with the decks as they were shuffled', function () {
    $transitions = MatchFixture::lost();
    $events = array_merge(...array_column($transitions, 'events'));

    expect(array_first($events)->type)->toBe('game_started')
        ->and(array_last($events)->type)->toBe('match_lost')
        ->and(array_column($events, 'type'))->not->toContain('match_won')
        ->and(array_last($transitions)->state->loss)->not->toBeNull()
        ->and(array_last($transitions)->state->isWon())->toBeFalse();
});
