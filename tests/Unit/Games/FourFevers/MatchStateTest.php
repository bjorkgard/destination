<?php

use App\Enums\BotLevel;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\TakeBack;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Map\Region;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\Question;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Carbon\CarbonImmutable;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();
    $this->ask = new ShareKnowledge('goteborg', 0, 1);
    $this->question = new Question(1, 0, $this->ask);

    // Seat 1 has the turn beside seat 0, who has the card that it can ask for.
    $this->position = MatchFixture::position([
        [Role::Scientist, 'goteborg', ['goteborg', 'riga']],
        [Role::OperationsExpert, 'goteborg', ['porto']],
    ], activeSeat: 1, pieces: ['goteborg' => ['static' => 1, 'moss' => 1]]);
    $this->act = fn (MatchState $match, int $seat, Action $action): MatchState => $match->after($action, $this->engine->apply($match->position, $seat, $action));
});

test('R13.4 a match reads back what it wrote, with a declined question and without the events', function () {
    $game = new Game;
    $moved = new Question(1, 0, new Move(MoveKind::ToPawn, 'riga', pawn: 0));

    new MatchState($this->position, [$this->question, $moved], [new GameEvent('passed', [])])->put($game);

    expect(MatchState::of($game))->toEqual(new MatchState($this->position, [$this->question, $moved]))
        ->and(array_keys($game->state))->toBe(['position', 'declined', 'earlier']);
});

test('R13.7 the positions to go back to are saved, and a match that was saved without them has none', function () {
    $game = new Game;
    $match = new MatchState($this->position, earlier: [$this->position->with(actionsLeft: 4), $this->position->with(actionsLeft: 3)]);

    $match->put($game);
    expect(MatchState::of($game))->toEqual($match);

    $game->state = array_diff_key($game->state, ['earlier' => true]);
    expect(MatchState::of($game)->earlier)->toBe([]);
});

test('R13.7 the seat whose turn it is can take back its last action, as the last choice', function (Phase $phase) {
    $match = new MatchState($this->position->with(phase: $phase), earlier: [$this->position]);

    expect($match->personActions($this->engine, 1))->toEqual([...$this->engine->personActions($match->position, 1), new TakeBack])
        ->and(new MatchState($match->position)->personActions($this->engine, 1))->toEqual($this->engine->personActions($match->position, 1));
})->with([Phase::Actions, Phase::Draw]);

test('R13.7 nothing is taken back when the match waits for something else', function (array $changes, int $seat) {
    $match = new MatchState($this->position->with(...$changes), earlier: [$this->position]);

    expect($match->personActions($this->engine, $seat))->toEqual($this->engine->personActions($match->position, $seat));
})->with([
    'the turn of another' => [[], 0],
    'a question, for the one who asks' => [['question' => new Question(1, 0, new ShareKnowledge('goteborg', 0, 1))], 1],
    'a question, for the one asked' => [['question' => new Question(1, 0, new ShareKnowledge('goteborg', 0, 1))], 0],
    'a question to the seat with the turn' => [['question' => new Question(0, 1, new ShareKnowledge('goteborg', 0, 1))], 1],
    'a Forecast' => [['forecastSeat' => 0], 1],
    'the pauses after the draw' => [['phase' => Phase::Spread], 1],
    'the end of the match' => [['cured' => Fever::cases()], 1],
]);

test('R13.4 a declined question is remembered, also while the next one is asked, until the position changes', function () {
    $other = new ShareKnowledge('goteborg', 0, 1);
    $declined = ($this->act)(($this->act)(new MatchState($this->position), 1, $this->ask), 0, new Answer(false));

    expect($declined->declined)->toEqual([$this->question])
        ->and(($this->act)($declined, 1, $other)->declined)->toEqual([$this->question])
        ->and(($this->act)($declined, 1, new Treat(Fever::Moss))->declined)->toBe([])
        ->and(($this->act)($declined, 1, new Pass)->declined)->toBe([]);
});

test('R13.4 a yes is not remembered', function () {
    expect(($this->act)(($this->act)(new MatchState($this->position), 1, $this->ask), 0, new Answer(true))->declined)->toBe([]);
});

test('R13.4 only the seat that asked is kept from asking for exactly the same again', function () {
    $match = new MatchState($this->position, [new Question(1, 0, new Move(MoveKind::Airlift, 'riga', pawn: 0))]);
    $actions = [new Move(MoveKind::Airlift, 'riga'), new Move(MoveKind::Airlift, 'riga', pawn: 0), new Move(MoveKind::Airlift, 'porto', pawn: 0), new Pass];

    expect($match->withoutDeclined(1, $actions))->toEqual([$actions[0], $actions[2], $actions[3]])
        ->and($match->withoutDeclined(0, $actions))->toEqual($actions);
});

test('R13.1 the events of every action are kept in order', function () {
    $match = ($this->act)(($this->act)(new MatchState($this->position), 1, $this->ask), 0, new Answer(false));

    expect(array_column($match->events, 'type'))->toBe(['share_asked', 'share_refused']);
});

// The file was saved by 1.7.0 just before a reshuffle, with three declined questions added to it. Never make it again: people
// have matches in play in that form. When this test fails, change the code so that it reads the old form too.
test('R7.3 a match that was saved by 1.7.0 loads, and its next reshuffle gives the same cards', function () {
    $saved = json_decode((string) file_get_contents(__DIR__.'/../../../Fixtures/Games/FourFevers/match-1.7.0.json'), true, flags: JSON_THROW_ON_ERROR);
    $game = new Game;
    $game->state = $saved['state'];

    $match = MatchState::of($game);
    $reshuffled = $this->engine->apply($match->position, $match->position->seatToAct(), new GoOn)->state;

    expect(array_slice($reshuffled->infectionDeck, 0, count($match->position->infectionDiscard)))->toBe($saved['infectionCardsAfterReshuffle'])
        ->and($match->declined)->toEqual([
            new Question(1, 0, new ShareKnowledge('goteborg', 0, 1)),
            new Question(1, 0, new Move(MoveKind::ToPawn, 'riga', pawn: 0)),
            new Question(1, 0, new PlayEvent(Event::Airlift, pawn: 0, cityId: 'riga')),
        ]);
});

// The file was saved by 1.12.0 after two actions, with a declined question added to it. Never make it again, see above.
test('R13.7 a match that was saved by 1.12.0 loads without anything of a room, and takes back its last action', function () {
    $saved = json_decode((string) file_get_contents(__DIR__.'/../../../Fixtures/Games/FourFevers/match-1.12.0.json'), true, flags: JSON_THROW_ON_ERROR);
    $game = new Game;
    $game->state = $saved['state'];

    $match = MatchState::of($game);

    expect($match)->toEqual(new MatchState($match->position, [new Question(1, 0, new Move(MoveKind::ToPawn, 'riga', pawn: 0))], earlier: $match->earlier))
        ->and($match->earlier)->toHaveCount(2)
        ->and($match->position->seats[0]->cityId)->toBe('helsinki')
        ->and($match->takenBack()->position->seats[0]->cityId)->toBe('goteborg')
        ->and($match->personActions($this->engine, 0))->toContainEqual(new TakeBack);

    // The room of a later version reads it too.
    $game->setDateFormat('Y-m-d H:i:s')->code = 'ABC234';
    $match->planned($this->engine, [1 => BotLevel::Easy], 5, CarbonImmutable::parse('2026-12-30'))->put($game);
    expect($game->state)->toMatchArray($saved['state']);
});

// These values are written into saved matches. A rename stops matches in play from loading.
test('the values of every enum that is saved in a match do not change', function (string $enum, array $values) {
    expect(array_column($enum::cases(), 'value'))->toBe($values);
})->with([
    [Phase::class, ['actions', 'draw', 'intensify', 'second-epidemic', 'spread', 'infection-card']],
    [Fever::class, ['ember', 'glass', 'moss', 'static']],
    [Role::class, ['contingency-planner', 'dispatcher', 'medic', 'operations-expert', 'quarantine-specialist', 'researcher', 'scientist']],
    [Event::class, ['airlift', 'forecast', 'government-grant', 'one-quiet-night', 'resilient-population']],
    [Loss::class, ['outbreaks', 'pieces', 'player-cards']],
    [Difficulty::class, ['introductory', 'standard', 'heroic']],
    [MoveKind::class, ['drive-or-ferry', 'direct-flight', 'charter-flight', 'shuttle-flight', 'to-pawn', 'station-flight', 'airlift']],
    [WaitingKind::class, ['nobody', 'answer', 'forecast', 'discard', 'event', 'turn', 'pause', 'bot']],
    [Region::class, ['americas', 'europe', 'africa-and-the-gulf', 'asia-and-the-pacific']],
]);
