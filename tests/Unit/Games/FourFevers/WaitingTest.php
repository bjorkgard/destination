<?php

use App\Enums\BotLevel;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\TakeBack;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Games\FourFevers\Waiting;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use App\Models\GameSeat;
use Carbon\CarbonImmutable;
use Tests\Unit\Games\FourFevers\MatchFixture;

const SEVEN_CARDS = ['porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana', 'denver'];

/**
 * Seats 0 to 2 in Göteborg with these cards. Seat 0 has the turn.
 *
 * @param  list<list<string>>  $hands
 */
function threeHands(array $hands, mixed ...$changes): GameState
{
    $roles = [Role::OperationsExpert, Role::Scientist, Role::Medic];

    return MatchFixture::position(array_map(fn (array $cards, int $seat) => [$roles[$seat], 'goteborg', $cards], $hands, array_keys($hands)), ...$changes);
}

/**
 * Whom the clock is for, how many seconds after the start it ends, and how many were left of the turn when it was set.
 *
 * @return array{WaitingKind, int|null, int|null, int}
 */
function clockOf(MatchState $match): array
{
    $clock = $match->clock;

    $endsIn = $clock->endsAt === null ? null : (int) secondsIn(0)->diffInSeconds($clock->endsAt);

    return [$clock->waiting->kind, $clock->waiting->seat, $endsIn, $clock->turnSeconds];
}

function secondsIn(int $seconds): CarbonImmutable
{
    return CarbonImmutable::parse('2026-12-30 20:00:00')->addSeconds($seconds);
}

beforeEach(function () {
    $this->engine = MatchFixture::engine();
    $this->waiting = fn (MatchState $match, array $bots = []): Waiting => Waiting::for($match, $bots, $this->engine);
    $this->start = fn (GameState $position, array $bots = []): MatchState => new MatchState($position)->planned($this->engine, $bots, 1, secondsIn(0));

    // One action, saved that many seconds after the start.
    $this->play = fn (MatchState $match, int $seat, Action $action, int $second, array $bots = []): MatchState => $match
        ->play($this->engine, $seat, $action, $bots)
        ->planned($this->engine, $bots, 2, secondsIn($second));
    $this->planned = fn (MatchState $match, int $second, array $bots = []): MatchState => $match->planned($this->engine, $bots, 3, secondsIn($second));
});

test('R13.5 the first that fits decides whom the match waits for', function (array $hands, array $changes, array $match, array $bots, WaitingKind $kind, ?int $seat) {
    $waiting = ($this->waiting)(new MatchState(threeHands($hands, ...$changes), ...$match), $bots);

    expect($waiting)->toEqual(new Waiting($kind, $seat));
})->with(function () {
    $question = new Question(0, 1, new ShareKnowledge('goteborg', 0, 1));
    $noCards = [[], [], []];
    $over = [[], [], [...SEVEN_CARDS, 'riga']];
    $held = [[], ['forecast'], ['airlift']];

    return [
        'nobody, the match is over' => [$noCards, ['cured' => Fever::cases()], [], [], WaitingKind::Nobody, null],
        'a person who is asked' => [[['goteborg'], [], []], ['question' => $question], [], [], WaitingKind::Answer, 1],
        'a bot that is asked' => [[['goteborg'], [], []], ['question' => $question], [], [1 => BotLevel::Easy], WaitingKind::Bot, 1],
        'a person with a Forecast' => [$noCards, ['forecastSeat' => 2], [], [], WaitingKind::Forecast, 2],
        'a bot with a Forecast' => [$noCards, ['forecastSeat' => 2], [], [2 => BotLevel::Easy], WaitingKind::Bot, 2],
        'a person over the hand limit' => [$over, [], [], [], WaitingKind::Discard, 2],
        'a person over the hand limit in the own turn' => [$over, ['activeSeat' => 2], [], [], WaitingKind::Discard, 2],
        'a bot over the hand limit' => [$over, [], [], [2 => BotLevel::Easy], WaitingKind::Bot, 2],
        'someone over the hand limit before a "Wait"' => [[[], ['forecast'], [...SEVEN_CARDS, 'riga']], [], ['waits' => [1]], [], WaitingKind::Discard, 2],
        'the first with "Wait" after the seat with the turn' => [$held, [], ['waits' => [2, 1]], [], WaitingKind::Event, 1],
        'the first with "Wait" when the order goes past the last seat' => [[['forecast'], [], ['airlift']], ['activeSeat' => 1], ['waits' => [0, 2]], [], WaitingKind::Event, 2],
        'a "Wait" in the turn of a bot' => [$held, [], ['waits' => [2]], [0 => BotLevel::Easy], WaitingKind::Event, 2],
        'nobody with "Wait" who has nothing to play now' => [[[], ['forecast'], []], ['phase' => Phase::Intensify], ['waits' => [1]], [], WaitingKind::Turn, 0],
        'nobody with "Wait" whose seat a bot plays by now' => [$held, [], ['waits' => [1]], [1 => BotLevel::Easy], WaitingKind::Turn, 0],
        'a person whose turn it is' => [$held, [], [], [], WaitingKind::Turn, 0],
        'people with an event in the turn of a bot' => [$held, [], [], [0 => BotLevel::Easy], WaitingKind::Pause, null],
        'the one who has not said "Do not play"' => [$held, [], ['passes' => [1]], [0 => BotLevel::Easy], WaitingKind::Pause, null],
        'the bot when everyone has said "Do not play"' => [$held, [], ['passes' => [1, 2]], [0 => BotLevel::Easy], WaitingKind::Bot, 0],
        'the bot when the others were silent' => [$held, [], ['passes' => [1], 'silent' => [2]], [0 => BotLevel::Easy], WaitingKind::Bot, 0],
        'the bot when only bots hold events' => [$held, [], [], [0 => BotLevel::Easy, 1 => BotLevel::Easy, 2 => BotLevel::Easy], WaitingKind::Bot, 0],
        'the bot whose turn it is' => [$noCards, [], [], [0 => BotLevel::Easy], WaitingKind::Bot, 0],
    ];
});

test('R13.5 each kind has its own time, and a bot has none', function (GameState $position, array $match, array $bots, ?int $seconds) {
    $planned = ($this->planned)(new MatchState($position, ...$match), 0, $bots);

    expect(clockOf($planned)[2])->toBe($seconds);
})->with([
    'a turn' => [fn () => threeHands([[], [], []]), [], [], 180],
    'an answer' => [fn () => threeHands([['goteborg'], [], []], question: new Question(0, 1, new ShareKnowledge('goteborg', 0, 1))), [], [], 60],
    'a Forecast' => [fn () => threeHands([[], [], []], forecastSeat: 1), [], [], 60],
    'a hand over the limit' => [fn () => threeHands([[], [], [...SEVEN_CARDS, 'riga']]), [], [], 60],
    'after "Wait"' => [fn () => threeHands([[], ['airlift'], []]), ['waits' => [1]], [], 30],
    'to press "Wait"' => [fn () => threeHands([[], ['airlift'], []]), [], [0 => BotLevel::Easy], 20],
    'a bot' => [fn () => threeHands([[], [], []]), [], [0 => BotLevel::Easy], null],
    'a match that is over' => [fn () => threeHands([[], [], []], cured: Fever::cases()), [], [], null],
]);

test('R13.5 the clock of the turn stands still while another person answers, and goes on with what was left', function (bool $isYes) {
    $match = ($this->start)(threeHands([['goteborg'], [], []]));
    expect(clockOf($match))->toBe([WaitingKind::Turn, 0, 180, 180]);

    $asked = ($this->play)($match, 0, new ShareKnowledge('goteborg', 0, 1), 50);
    expect(clockOf($asked))->toBe([WaitingKind::Answer, 1, 110, 130]);

    $answered = ($this->play)($asked, 1, new Answer($isYes), 90);
    expect(clockOf($answered))->toBe([WaitingKind::Turn, 0, 220, 130]);

    // The rest of the turn has one clock.
    expect(clockOf(($this->play)($answered, 0, new Pass, 100)))->toBe([WaitingKind::Turn, 0, 220, 130]);
})->with(['a yes' => true, 'a no' => false]);

test('R13.4 a bot that is asked says yes at once, so the clock of the turn never stops', function () {
    $match = ($this->play)(($this->start)(threeHands([['goteborg'], [], []])), 0, new ShareKnowledge('goteborg', 0, 1), 50, [1 => BotLevel::Easy]);

    expect($match->position->seats[1]->cards)->toBe(['goteborg'])
        ->and(array_column($match->events, 'type'))->toBe(['share_asked', 'card_shared'])
        ->and(clockOf($match))->toBe([WaitingKind::Turn, 0, 180, 180]);
});

test('R13.5 two discards share one clock', function () {
    $match = ($this->start)(threeHands([[], [...SEVEN_CARDS, 'riga', 'cebu'], []]));

    $first = ($this->play)($match, 1, new Discard('riga'), 25);
    expect(clockOf($first))->toBe([WaitingKind::Discard, 1, 60, 180]);

    expect(clockOf(($this->play)($first, 1, new Discard('cebu'), 40)))->toBe([WaitingKind::Turn, 0, 220, 180]);
});

test('R13.5 a bot that gets an eighth card stops the clock of the person, who gets it back once', function () {
    $bots = [1 => BotLevel::Easy];
    $match = ($this->start)(threeHands([['goteborg'], SEVEN_CARDS, []]), $bots);

    $shared = ($this->play)($match, 0, new ShareKnowledge('goteborg', 0, 1), 50, $bots);
    expect(clockOf($shared))->toBe([WaitingKind::Bot, 1, null, 130]);

    $discarded = ($this->play)($shared, 1, new Discard('porto'), 52, $bots);
    expect(clockOf($discarded))->toBe([WaitingKind::Turn, 0, 182, 130])
        ->and(clockOf(($this->play)($discarded, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 70, $bots)))->toBe([WaitingKind::Turn, 0, 182, 130]);
});

test('R13.1 two people who pressed "Wait" get a time of their own each, in turn order from the seat with the turn', function () {
    $match = ($this->start)(threeHands([['one-quiet-night'], ['forecast'], ['airlift']], activeSeat: 1));

    $both = ($this->planned)($match->with(waits: [0, 2]), 10);
    expect(clockOf($both))->toBe([WaitingKind::Event, 2, 40, 170]);

    $second = ($this->play)($both, 2, new PlayEvent(Event::Airlift, cityId: 'riga'), 15);
    expect($second->waits)->toBe([0])
        ->and(clockOf($second))->toBe([WaitingKind::Event, 0, 45, 170]);

    $none = ($this->play)($second, 0, new PlayEvent(Event::OneQuietNight), 20);
    expect($none->waits)->toBe([])
        ->and(clockOf($none))->toBe([WaitingKind::Turn, 1, 190, 170]);
});

test('R13.5 "Wait" and then Airlift asks the other person, and the turn goes on after a yes or a no', function (bool $isYes, array $cards, array $playable) {
    $match = ($this->planned)(($this->start)(threeHands([['cebu'], ['airlift'], []]))->with(waits: [1]), 10);

    $asked = ($this->play)($match, 1, new PlayEvent(Event::Airlift, pawn: 2, cityId: 'riga'), 20);
    expect(clockOf($asked))->toBe([WaitingKind::Answer, 2, 80, 170])
        ->and($asked->waits)->toBe([])
        ->and($asked->personActions($this->engine, 0, []))->toBe([])
        ->and($asked->personActions($this->engine, 1, []))->toBe([])
        ->and($asked->personActions($this->engine, 2, []))->toEqual([new Answer(true), new Answer(false)]);

    $answered = ($this->play)($asked, 2, new Answer($isYes), 30);
    expect(clockOf($answered))->toBe([WaitingKind::Turn, 0, 200, 170])
        ->and($answered->position->seats[2]->cityId)->toBe($isYes ? 'riga' : 'goteborg')
        // After a no the event is still theirs, and they can press "Wait" again.
        ->and($answered->position->seats[1]->cards)->toBe($cards)
        ->and($answered->holders($this->engine, []))->toBe($playable);
})->with(['a yes' => [true, [], []], 'a no' => [false, ['airlift'], [1]]]);

test('R13.5 "Wait" and then Forecast gives the player time for the order, before the turn and the next "Wait"', function () {
    $match = ($this->planned)(($this->start)(threeHands([[], ['forecast'], ['airlift']]))->with(waits: [1, 2]), 10);

    $shown = ($this->play)($match, 1, new PlayEvent(Event::Forecast), 20);
    expect(clockOf($shown))->toBe([WaitingKind::Forecast, 1, 80, 170])
        ->and($shown->personActions($this->engine, 2, []))->toBe([])
        ->and($shown->personActions($this->engine, 1, []))->toHaveCount(1);

    $ordered = ($this->play)($shown->with(forecastDraft: ['riga']), 1, $shown->personActions($this->engine, 1, [])[0], 30);
    expect($shown->personActions($this->engine, 1, [])[0])->toBeInstanceOf(OrderForecast::class)
        ->and($ordered->forecastDraft)->toBeNull()
        ->and(clockOf($ordered))->toBe([WaitingKind::Event, 2, 60, 170]);
});

test('R13.3 each pause in the turn of a bot has its own time, and those who said "Do not play" are asked again', function () {
    $bots = [0 => BotLevel::Easy];
    $match = ($this->start)(threeHands([[], ['airlift', 'forecast'], ['one-quiet-night']]), $bots);

    $onePassed = ($this->planned)($match->with(passes: [1]), 5, $bots);
    expect(clockOf($onePassed)[2])->toBe(20);

    $played = ($this->play)($onePassed, 2, new PlayEvent(Event::OneQuietNight), 12, $bots);
    expect($played->passes)->toBe([])
        ->and(clockOf($played))->toBe([WaitingKind::Pause, null, 32, 180]);
});

test('R13.3 "Do not play" lasts for one pause, silence for the turn, and both end with it', function () {
    $bots = [0 => BotLevel::Easy];
    $match = ($this->start)(threeHands([[], ['airlift'], ['one-quiet-night']]), $bots)->with(passes: [1], silent: [2], botTurn: 0);

    $next = ($this->play)($match, 0, new Pass, 10, $bots);
    expect($next->passes)->toBe([])
        ->and($next->silent)->toBe([2])
        ->and($next->botTurn)->toBe(0);

    $last = new MatchState(threeHands([[], ['airlift'], ['one-quiet-night']], phase: Phase::InfectionCard, infectionCardsLeft: 1), waits: [], silent: [2], botTurn: 0, clock: $match->clock);
    $newTurn = ($this->play)($last, 0, new GoOn, 20, $bots);
    expect($newTurn->position->activeSeat)->toBe(1)
        ->and($newTurn->silent)->toBe([])
        ->and($newTurn->botTurn)->toBeNull()
        ->and(clockOf($newTurn))->toBe([WaitingKind::Turn, 1, 200, 180]);
});

test('R13.5 the clock and the choices follow one order', function () {
    $position = threeHands([['cebu'], ['airlift'], ['one-quiet-night']]);
    $choices = fn (MatchState $match, array $bots = []): array => array_map(
        fn (int $seat) => array_values(array_unique(array_map(fn (Action $action) => $action::class, $match->personActions($this->engine, $seat, $bots)))),
        [0, 1, 2],
    );
    $turn = [Move::class, Pass::class];

    expect($choices(new MatchState($position)))->toBe([$turn, [PlayEvent::class], [PlayEvent::class]])
        ->and($choices(new MatchState($position, waits: [2, 1])))->toBe([[], [PlayEvent::class], []])
        ->and($choices(new MatchState($position, waits: [2])))->toBe([[], [], [PlayEvent::class]])
        ->and($choices(new MatchState($position), [0 => BotLevel::Easy, 2 => BotLevel::Easy]))->toBe([[], [PlayEvent::class], []])
        ->and($choices(new MatchState($position, earlier: [$position])))->toBe([[...$turn, TakeBack::class], [PlayEvent::class], [PlayEvent::class]])
        ->and($choices(new MatchState($position, waits: [1], earlier: [$position])))->toBe([[], [PlayEvent::class], []]);
});

test('R13.3 only a change of the position begins a new pause', function () {
    $bots = [0 => BotLevel::Easy];
    $match = ($this->start)(threeHands([[], ['airlift'], ['one-quiet-night']]), $bots);

    expect($match->pauseVersion)->toBe(1)
        ->and(($this->planned)($match->with(passes: [1]), 5, $bots)->pauseVersion)->toBe(1)
        ->and(($this->play)($match, 0, new Pass, 5, $bots)->pauseVersion)->toBe(2);
});

test('R13.3 a question that gets a no leaves "Do not play" as it was', function () {
    $bots = [0 => BotLevel::Easy];
    $match = ($this->start)(threeHands([[], ['airlift'], ['one-quiet-night']]), $bots)->with(passes: [2]);

    $asked = ($this->play)($match, 1, new PlayEvent(Event::Airlift, pawn: 2, cityId: 'riga'), 5, $bots);
    $refused = ($this->play)($asked, 2, new Answer(false), 8, $bots);

    expect($refused->passes)->toBe([2]);
});

test('R13.6 the turn goes on once where it stopped, with the time that was left', function () {
    $match = ($this->start)(threeHands([['goteborg'], [], []]));
    $driven = ($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 10);
    $home = ($this->play)($driven, 0, new Move(MoveKind::DriveOrFerry, 'goteborg'), 20);
    $asked = ($this->play)($home, 0, new ShareKnowledge('goteborg', 0, 1), 50);

    $answered = ($this->play)($asked, 1, new Answer(false), 90);

    expect($answered->position)->toEqual($home->position)
        ->and(clockOf($answered))->toBe([WaitingKind::Turn, 0, 220, 130])
        ->and(clockOf(($this->planned)($answered, 100)))->toBe([WaitingKind::Turn, 0, 220, 130]);
});

test('R12.8 a bot plays a seat that is held, or whose turn it finishes, at the normal level, and the seat keeps what it has', function () {
    $seats = [
        new GameSeat(['seat' => 0]),
        new GameSeat(['seat' => 1, 'held_by_bot' => true]),
        new GameSeat(['seat' => 2]),
        new GameSeat(['seat' => 3, 'bot_level' => BotLevel::Easy]),
    ];
    $game = new Game()->setRelation('seats', collect($seats));
    $match = new MatchState(threeHands([['cebu'], ['airlift'], []])->withSeat(2, storedEvent: Event::Forecast), botTurn: 2);

    expect($match->botLevels($game))->toBe([1 => BotLevel::Normal, 2 => BotLevel::Normal, 3 => BotLevel::Easy])
        ->and(new MatchState($match->position)->botLevels($game))->toBe([1 => BotLevel::Normal, 3 => BotLevel::Easy]);

    $moved = ($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 5, $match->botLevels($game));
    expect([$moved->position->seats[1], $moved->position->seats[2]])->toEqual([$match->position->seats[1], $match->position->seats[2]]);
});

test('R13.7 a yes to a question can be taken back with the action, also with the card that was discarded because of it', function (array $cards, array $steps) {
    $match = ($this->start)(threeHands([['goteborg', 'riga'], $cards, []]));
    $driven = ($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 5);
    $home = ($this->play)($driven, 0, new Move(MoveKind::DriveOrFerry, 'goteborg'), 6);

    $after = ($this->play)($home, 0, new ShareKnowledge('goteborg', 0, 1), 7);
    expect($after->earlier)->toEqual([$match->position, $driven->position]);

    foreach ($steps as $second => $step) {
        $after = ($this->play)($after, 1, $step, 8 + $second);
    }

    expect($after->earlier)->toEqual([$match->position, $driven->position, $home->position])
        ->and(array_last($after->personActions($this->engine, 0, [])))->toEqual(new TakeBack)
        ->and($after->takenBack()->position)->toEqual($home->position);
})->with([
    'a yes' => [['cebu'], [new Answer(true)]],
    'a yes and a discard' => [SEVEN_CARDS, [new Answer(true), new Discard('porto')]],
]);

test('R13.7 a no leaves what can be taken back as it was', function () {
    $match = ($this->start)(threeHands([['goteborg'], [], []], pieces: ['goteborg' => ['moss' => 1]]));
    $driven = ($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 5);
    $home = ($this->play)($driven, 0, new Move(MoveKind::DriveOrFerry, 'goteborg'), 6);

    $refused = ($this->play)(($this->play)($home, 0, new ShareKnowledge('goteborg', 0, 1), 7), 1, new Answer(false), 8);

    expect($refused->earlier)->toEqual([$match->position, $driven->position])
        ->and($refused->takenBack()->position)->toEqual($driven->position);
});

test('R13.7 an event that another person plays closes what came before it, and a refused one does not', function (?bool $isYes, array $earlier) {
    $match = ($this->start)(threeHands([[], ['airlift'], []]));
    $driven = ($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 5);

    $played = ($this->play)($driven, 1, new PlayEvent(Event::Airlift, pawn: $isYes === null ? null : 2, cityId: 'riga'), 6);

    if ($isYes !== null) {
        $played = ($this->play)($played, 2, new Answer($isYes), 7);
    }

    expect(array_map(fn (GameState $position) => $position->actionsLeft, $played->earlier))->toBe($earlier);
})->with(['the own pawn' => [null, []], 'a yes' => [true, []], 'a no' => [false, [4]]]);

test('R13.7 nothing that a bot does can be taken back, also when it finishes the turn of a person', function () {
    $bots = [0 => BotLevel::Easy];
    $match = ($this->start)(threeHands([[], [], []]), $bots)->with(earlier: [threeHands([[], [], []])]);

    expect(($this->play)($match, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'), 5, $bots)->earlier)->toBe([]);
});
