<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Bots\EasyBot;
use App\Games\FourFevers\Bots\HardBot;
use App\Games\FourFevers\Bots\NormalBot;
use App\Games\FourFevers\Bots\Reason;
use App\Games\FourFevers\Bots\ReasonKind;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use Random\Engine\Mt19937;
use Random\Randomizer;
use Tests\Unit\Games\FourFevers\MatchFixture;

const FIVE_OF_STATIC = ['busan', 'cebu', 'hanoi', 'perth', 'sapporo'];

const FOUR_OF_GLASS = ['athens', 'dublin', 'porto', 'prague'];

/**
 * Seat 0 has the turn, and seat 1 is far away in Guayaquil. The roles change nothing unless a test says so. Every infection
 * card that is not in the discard pile is in the deck, those of the known layers on top.
 *
 * @param  list<string>  $onTop
 */
function turnFarFromTeam(string $cityId, array $cards = [], array $onTop = [], mixed ...$changes): GameState
{
    $discard = $changes['infectionDiscard'] ?? [];
    $cityIds = array_keys(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json')->cities);

    return MatchFixture::position([
        [Role::ContingencyPlanner, $cityId, $cards],
        [Role::Medic, 'guayaquil', []],
    ], ...$changes)->with(infectionDiscard: $discard, infectionDeck: [...$onTop, ...array_values(array_diff($cityIds, $discard, $onTop))]);
}

/**
 * Four seats, six stations and a hand full of ways to fly, so that no position has many more legal actions.
 */
function crowdedTurn(): GameState
{
    return MatchFixture::position([
        [Role::OperationsExpert, 'goteborg', ['goteborg', 'riga', 'cebu', 'dublin', 'accra', 'airlift', 'government-grant']],
        [Role::Medic, 'riga', FOUR_OF_GLASS],
        [Role::Researcher, 'goteborg', ['tunis', 'dakar', 'luanda']],
        [Role::QuarantineSpecialist, 'cebu', ['busan', 'hanoi', 'perth']],
    ], stations: ['goteborg', 'hanoi', 'tunis', 'havana', 'perth', 'nairobi'], pieces: [
        'riga' => ['glass' => 3], 'krakow' => ['glass' => 2], 'denver' => ['ember' => 3], 'havana' => ['ember' => 2],
        'cebu' => ['static' => 3], 'dakar' => ['moss' => 3], 'luanda' => ['moss' => 2], 'goteborg' => ['glass' => 1],
    ]);
}

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
    $this->engine = MatchFixture::engine();
    $this->bot = new HardBot($this->map);

    $this->choose = fn (GameState $state, array $refusingSeats = [], int $seed = 7): Action => $this->bot->choose(
        $state->withoutSecrets(),
        $state->seatToAct(),
        $this->engine->legalActions($state, $state->seatToAct()),
        new Randomizer(new Mt19937($seed)),
        $refusingSeats,
    );
    $this->reasonFor = fn (GameState $state, Action $action): ?Reason => $this->bot->reasonFor($state->withoutSecrets(), $state->seatToAct(), $action);

    // All that the bot does in the rest of the turn of seat 0, where every teammate who is asked says yes.
    $this->turn = function (GameState $state, array $refusingSeats = []): array {
        $actions = [];

        while ($state->phase === Phase::Actions && ! $state->isOver()) {
            $actions[] = $action = ($this->choose)($state, $refusingSeats);
            $state = $this->engine->outcomeOf($state, 0, $action);
        }

        return $actions;
    };
});

test('R5.1 R5.6 the bot walks two steps to a city with three pieces and treats it with the rest of the turn', function () {
    expect(($this->turn)(turnFarFromTeam('riga', pieces: ['bucharest' => ['glass' => 3]])))->toEqual([
        new Move(MoveKind::DriveOrFerry, 'krakow'),
        new Move(MoveKind::DriveOrFerry, 'bucharest'),
        new Treat(Fever::Glass),
        new Treat(Fever::Glass),
    ]);
});

test('R5.2 R5.8 the bot flies to a station and finds a cure in the same turn', function () {
    expect(array_slice(($this->turn)(turnFarFromTeam('perth', [...FIVE_OF_STATIC, 'goteborg'])), 0, 2))->toEqual([
        new Move(MoveKind::DirectFlight, 'goteborg'),
        new FindCure(Fever::Static, FIVE_OF_STATIC),
    ]);
});

test('R5.5 R5.8 far from every station, the bot builds one and finds a cure there', function () {
    expect(array_slice(($this->turn)(turnFarFromTeam('accra', [...FIVE_OF_STATIC, 'accra'], pieces: ['accra' => ['moss' => 3]])), 0, 2))->toEqual([
        new BuildStation(null),
        new FindCure(Fever::Static, FIVE_OF_STATIC),
    ]);
});

test('R4.2 the bot takes a first step that gains nothing by itself, where a normal bot stops', function () {
    // In Riga the seat keeps outbreaks away from both cities, so it treats one of them and comes back.
    $state = turnFarFromTeam('riga', pieces: ['krakow' => ['glass' => 3], 'helsinki' => ['glass' => 3]])->withSeat(0, role: Role::QuarantineSpecialist);
    $normal = new NormalBot($this->map)->choose($state->withoutSecrets(), 0, $this->engine->legalActions($state, 0), new Randomizer(new Mt19937(7)));

    $turn = ($this->turn)($state);

    expect($normal)->toEqual(new Pass)
        ->and($turn[0])->toBeInstanceOf(Move::class)
        ->and(array_slice($turn, 1))->toEqual([new Treat(Fever::Glass), new Treat(Fever::Glass), new Move(MoveKind::DriveOrFerry, 'riga')]);
});

test('R1.2 a plan that wins is taken at once, whatever else could be done first', function (string $cityId, Action ...$expected) {
    $state = turnFarFromTeam($cityId, FIVE_OF_STATIC, cured: [Fever::Ember, Fever::Glass, Fever::Moss], pieces: ['goteborg' => ['static' => 3], 'helsinki' => ['static' => 3]]);

    expect(($this->turn)($state))->toEqual($expected);
})->with([
    'at the station' => ['goteborg', new FindCure(Fever::Static, FIVE_OF_STATIC)],
    'a step away' => ['helsinki', new Move(MoveKind::DriveOrFerry, 'goteborg'), new FindCure(Fever::Static, FIVE_OF_STATIC)],
]);

test('R4.2 the bot stops when nothing helps, although it can walk for free', function () {
    $state = turnFarFromTeam('goteborg');

    expect(($this->choose)($state))->toEqual(new Pass)
        ->and(($this->reasonFor)($state, new Pass))->toEqual(new Reason(ReasonKind::NothingBetter));
});

test('R4.2 a role uses its own ability inside a plan, and another role does something else there', function (Role $role, GameState $state, Action ...$expected) {
    $turnOf = fn (Role $role): array => array_slice(($this->turn)($state->withSeat(0, role: $role)), 0, count($expected));

    expect($turnOf($role))->toEqual($expected)
        ->and($turnOf($role === Role::Scientist ? Role::Researcher : Role::Scientist))->not->toEqual($expected);
})->with(function () {
    $at = turnFarFromTeam(...);
    $drive = fn (string $cityId, ?int $pawn = null): Move => new Move(MoveKind::DriveOrFerry, $cityId, $pawn);

    return [
        'R11.1 an event is fetched and played, for a cure in the same turn' => [
            Role::ContingencyPlanner,
            $at('riga', FIVE_OF_STATIC, playerDiscard: ['airlift'], actionsLeft: 2),
            new FetchEvent(Event::Airlift), new PlayEvent(Event::Airlift, cityId: 'goteborg'), new FindCure(Fever::Static, FIVE_OF_STATIC),
        ],
        'R11.4 a teammate with the cards for a cure is moved all the way to the station' => [
            Role::Dispatcher,
            $at('perth')->withSeat(1, cityId: 'riga', cards: FIVE_OF_STATIC),
            $drive('helsinki', 1), $drive('goteborg', 1), new Pass,
        ],
        'R11.6 one action takes all three pieces' => [
            Role::Medic,
            $at('riga', pieces: ['helsinki' => ['glass' => 3]]),
            $drive('helsinki'), new Treat(Fever::Glass), new Pass,
        ],
        'R11.9 a station is built without a card, for a cure in the same turn' => [
            Role::OperationsExpert,
            $at('luanda', FIVE_OF_STATIC, pieces: ['luanda' => ['moss' => 3]]),
            new BuildStation(null), new FindCure(Fever::Static, FIVE_OF_STATIC),
        ],
        'R11.10 a spare card pays for a flight from the station to another city' => [
            Role::OperationsExpert,
            $at('helsinki', ['riga'], cured: [Fever::Glass], pieces: ['perth' => ['static' => 3]]),
            $drive('goteborg'), new Move(MoveKind::StationFlight, 'perth', card: 'riga'), new Treat(Fever::Static), new Treat(Fever::Static),
        ],
        'R11.11 the turn ends between two cities that are about to break out' => [
            Role::QuarantineSpecialist,
            $at('marseille', pieces: ['krakow' => ['glass' => 3], 'helsinki' => ['glass' => 3]]),
            $drive('prague'), $drive('krakow'), new Treat(Fever::Glass), $drive('riga'),
        ],
        'R11.13 a card of another city is given to a teammate a step away' => [
            Role::Researcher,
            $at('marseille', ['riga'])->withSeat(1, cityId: 'tunis', cards: FOUR_OF_GLASS),
            $drive('tunis'), new ShareKnowledge('riga', 0, 1),
        ],
        'R11.14 four cards are enough for a cure' => [
            Role::Scientist,
            $at('helsinki', FOUR_OF_GLASS),
            $drive('goteborg'), new FindCure(Fever::Glass, FOUR_OF_GLASS),
        ],
    ];
});

test('R7.3 R8.1 of two equal cities, the bot goes to the one whose infection card is more likely to come soon', function (string $expected, GameState $state) {
    expect(($this->choose)($state))->toEqual(new Move(MoveKind::DriveOrFerry, $expected));
})->with(function () {
    $between = fn (array $onTop = [], mixed ...$changes): GameState => turnFarFromTeam('riga', [], $onTop, ...['pieces' => ['krakow' => ['glass' => 2], 'helsinki' => ['glass' => 2]], ...$changes]);
    $withoutEpidemics = ['cebu', 'busan', 'hanoi', 'perth'];

    return [
        'an epidemic put Kraków on top' => ['krakow', $between(['krakow'], knownLayers: [1])],
        'an epidemic put Helsinki on top' => ['helsinki', $between(['helsinki'], knownLayers: [1])],
        'Kraków is in the smaller layer' => ['krakow', $between(['krakow', 'denver', 'helsinki', 'houston', 'havana', 'manaus'], knownLayers: [2, 4])],
        'Helsinki is in the smaller layer' => ['helsinki', $between(['helsinki', 'denver', 'krakow', 'houston', 'havana', 'manaus'], knownLayers: [2, 4])],
        'Kraków is discarded, and no epidemic is left' => ['helsinki', $between(infectionDiscard: ['krakow'], playerDeck: $withoutEpidemics)],
        'Helsinki is discarded, and no epidemic is left' => ['krakow', $between(infectionDiscard: ['helsinki'], playerDeck: $withoutEpidemics)],
        'Kraków is discarded, and an epidemic is about to come' => ['krakow', $between(infectionDiscard: ['krakow'], playerDeck: ['epidemic', ...array_slice($withoutEpidemics, 1)])],
        'Helsinki is discarded, and an epidemic is about to come' => ['helsinki', $between(infectionDiscard: ['helsinki'], playerDeck: ['epidemic', ...array_slice($withoutEpidemics, 1)])],
    ];
});

test('R4.3 the seed of the match and the order within a layer change nothing, even when the bot could see them', function () {
    $compared = 0;

    foreach (array_merge(...array_map(MatchFixture::random(...), [1, 2, 3])) as $index => $transition) {
        $state = $transition->state;

        // Only a position with layers of several cards tells anything. One in five is enough.
        if ($state->isOver() || $state->forecastSeat !== null || max([0, ...$state->knownLayers]) < 2 || $index % 5 !== 0) {
            continue;
        }

        $deck = $state->infectionDeck;
        $reversed = [];

        foreach ([...$state->knownLayers, count($deck)] as $layer) {
            array_push($reversed, ...array_reverse(array_splice($deck, 0, $layer)));
        }

        $other = $state->with(seed: 'another', playerDeck: array_reverse($state->playerDeck), infectionDeck: $reversed);
        $seat = $state->seatToAct();
        $legalActions = $this->engine->legalActions($state, $seat);
        $decide = function (GameState $seen) use ($seat, $legalActions): array {
            $action = $this->bot->choose($seen, $seat, $legalActions, new Randomizer(new Mt19937(7)));

            return [$action, $this->bot->reasonFor($seen, $seat, $action)];
        };

        expect($decide($other))->toEqual($decide($state));
        $compared++;
    }

    expect($compared)->toBeGreaterThan(20);
});

test('R13.4 after a no the bot does not walk back to the one who refused, whoever has the card', function (array $own, array $others) {
    $state = turnFarFromTeam('helsinki', $own, pieces: ['goteborg' => ['static' => 1]])->withSeat(1, cityId: 'riga', cards: $others);

    expect(($this->choose)($state))->toEqual(new Move(MoveKind::DriveOrFerry, 'riga'))
        ->and(($this->turn)($state, [1]))->toEqual([new Move(MoveKind::DriveOrFerry, 'goteborg'), new Treat(Fever::Static), new Pass]);
})->with([
    'the other' => [FOUR_OF_GLASS, ['riga']],
    'the bot' => [['riga'], FOUR_OF_GLASS],
]);

test('R13.4 after a no the bot still trades with another player, and treats on the way', function () {
    $state = MatchFixture::position([
        [Role::Scientist, 'helsinki', ['athens', 'dublin']],
        [Role::Medic, 'riga', ['riga']],
        [Role::ContingencyPlanner, 'krakow', ['krakow']],
    ], pieces: ['krakow' => ['glass' => 2]]);

    expect(($this->turn)($state))->toContainEqual(new ShareKnowledge('riga', 1, 0));

    $turn = ($this->turn)($state, [1]);

    expect($turn)->toContainEqual(new ShareKnowledge('krakow', 2, 0))
        ->toContainEqual(new Treat(Fever::Glass))
        ->not->toContainEqual(new ShareKnowledge('riga', 1, 0));
});

test('R13.4 R11.5 after a no the pawn of that player is in no plan', function (Role $role, array $cards) {
    $state = turnFarFromTeam('perth', $cards)->withSeat(0, role: $role)->withSeat(1, cityId: 'riga', cards: FIVE_OF_STATIC);

    expect(($this->choose)($state)->pawn)->toBe(1)
        ->and(($this->choose)($state, [1]))->toEqual(new Pass);
})->with([
    'moved by an ability' => [Role::Dispatcher, []],
    'moved by Airlift' => [Role::Scientist, ['airlift']],
]);

test('R4.2 in a crowded position the bot stops at 600 positions, its reason included, with a legal action', function () {
    $state = crowdedTurn();
    $legalActions = $this->engine->legalActions($state, 0);

    $action = ($this->choose)($state);
    $reason = ($this->reasonFor)($state, $action);

    expect(count($legalActions))->toBeGreaterThan(700)
        ->and($this->bot->positionsScored)->toBe(600)
        ->and($legalActions)->toContainEqual($action)
        ->and($action)->not->toEqual(new Pass)
        ->and($reason)->toBeInstanceOf(Reason::class);
});

test('R4.2 the bot tries no flight and no grant to a city where nothing waits', function (array $cards, Role $role) {
    // A legal action for every city, and only a few of them lead to a pawn, the station or a city of a card. One piece is no goal.
    $pieces = array_fill_keys(['accra', 'busan', 'cebu', 'dakar', 'denver', 'hanoi', 'havana', 'houston', 'luanda', 'manaus', 'nairobi', 'perth'], ['moss' => 1]);
    $state = turnFarFromTeam('goteborg', $cards, actionsLeft: 1, pieces: $pieces)->withSeat(0, role: $role);

    expect(count($this->engine->legalActions($state, 0)))->toBeGreaterThan(40);
    ($this->choose)($state);
    expect($this->bot->positionsScored)->toBeGreaterThan(1)->toBeLessThan(15);
})->with([
    'a Charter Flight' => [['goteborg'], Role::Scientist],
    'a flight from the station' => [['riga'], Role::OperationsExpert],
    'an Airlift' => [['airlift'], Role::Scientist],
    'a Government Grant' => [['government-grant'], Role::Scientist],
]);

test('R4.2 a position that is reached in two ways gets one score', function () {
    ($this->choose)(turnFarFromTeam('riga', actionsLeft: 2));

    // Riga, then Kraków and Helsinki, and then five cities. Riga and Tashkent are reached from both.
    expect($this->bot->positionsScored)->toBe(8);
});

test('the reason of a move is what the whole plan helps most, also when the move gains nothing by itself', function (GameState $state, array $refusingSeats, Reason $expected) {
    $action = ($this->choose)($state, $refusingSeats);

    expect($action)->toBeInstanceOf(Move::class)
        ->and(($this->reasonFor)($state, $action))->toEqual($expected);
})->with(function () {
    $between = turnFarFromTeam('riga', pieces: ['krakow' => ['glass' => 3], 'helsinki' => ['glass' => 3]])->withSeat(0, role: Role::QuarantineSpecialist);

    return [
        'a city that is treated' => [$between, [], new Reason(ReasonKind::Danger, cityId: 'krakow')],
        'after a no' => [$between->withSeat(0, cards: FOUR_OF_GLASS)->withSeat(1, cityId: 'riga', cards: ['riga']), [1], new Reason(ReasonKind::Danger, cityId: 'krakow')],
        'a cure at the end of the turn' => [turnFarFromTeam('riga', FIVE_OF_STATIC, pieces: ['helsinki' => ['glass' => 3]]), [], new Reason(ReasonKind::Cure, fever: Fever::Static)],
        'a cure, by way of a city that the move itself helps more' => [
            turnFarFromTeam('riga', FIVE_OF_STATIC, ['helsinki'], knownLayers: [1], pieces: ['helsinki' => ['glass' => 3]]),
            [],
            new Reason(ReasonKind::Cure, fever: Fever::Static),
        ],
        'an event that is fetched after the move' => [
            turnFarFromTeam('riga', FIVE_OF_STATIC, playerDiscard: ['one-quiet-night'], actionsLeft: 2, pieces: ['helsinki' => ['glass' => 3]]),
            [],
            new Reason(ReasonKind::Event),
        ],
    ];
});

test('the reason of any other step is what the step itself helps most, and that of the plan when it is not true for the step', function (GameState $state, Action $step, Reason $expected) {
    expect(($this->choose)($state))->toEqual($step)
        ->and(($this->reasonFor)($state, $step))->toEqual($expected);
})->with(function () {
    $cureOf = fn (Fever $fever): Reason => new Reason(ReasonKind::Cure, fever: $fever);
    $dangerIn = fn (string $cityId): Reason => new Reason(ReasonKind::Danger, cityId: $cityId);

    return [
        'a question for a card, before a treatment in another city' => [
            turnFarFromTeam('krakow', ['athens'], pieces: ['prague' => ['glass' => 3]])->withSeat(0, role: Role::Scientist)->withSeat(1, cityId: 'krakow', cards: ['krakow']),
            new ShareKnowledge('krakow', 1, 0),
            $cureOf(Fever::Glass),
        ],
        'a treatment on the way to a cure' => [
            turnFarFromTeam('helsinki', FIVE_OF_STATIC, pieces: ['helsinki' => ['glass' => 2]], actionsLeft: 3),
            new Treat(Fever::Glass),
            $dangerIn('helsinki'),
        ],
        // The first of three cards leaves both hands farther from a cure than one was.
        'a card that is given and helps nothing alone' => [
            turnFarFromTeam('riga', array_slice(FOUR_OF_GLASS, 0, 3), actionsLeft: 3)->withSeat(0, role: Role::Researcher)->withSeat(1, role: Role::Scientist, cityId: 'riga'),
            new ShareKnowledge('athens', 0, 1),
            $cureOf(Fever::Glass),
        ],
        'an Airlift to a cure, in a city that the flight itself helps more' => [
            turnFarFromTeam('riga', [...FIVE_OF_STATIC, 'airlift'], ['goteborg'], knownLayers: [1], pieces: ['goteborg' => ['glass' => 3, 'static' => 3]], actionsLeft: 1),
            new PlayEvent(Event::Airlift, cityId: 'goteborg'),
            $cureOf(Fever::Static),
        ],
        'an event that is fetched and played in the plan' => [
            turnFarFromTeam('riga', FIVE_OF_STATIC, playerDiscard: ['airlift'], actionsLeft: 2),
            new FetchEvent(Event::Airlift),
            $cureOf(Fever::Static),
        ],
        'an event that is fetched and played, before another one is fetched and kept' => [
            turnFarFromTeam('riga', playerDiscard: ['airlift', 'one-quiet-night'], pieces: ['bucharest' => ['glass' => 2]], actionsLeft: 2),
            new FetchEvent(Event::Airlift),
            $dangerIn('bucharest'),
        ],
        'an event that is fetched and kept, in a plan that helps a city more' => [
            turnFarFromTeam('riga', playerDiscard: ['one-quiet-night'], pieces: ['bucharest' => ['glass' => 3, 'ember' => 3]]),
            new FetchEvent(Event::OneQuietNight),
            new Reason(ReasonKind::Event),
        ],
    ];
});

test('no reason is given for another action, seat or position than the last choice', function () {
    $state = turnFarFromTeam('riga', pieces: ['krakow' => ['glass' => 3]]);
    $action = ($this->choose)($state);
    $reasonFor = fn (GameState $state, int $seat, Action $action): ?Reason => $this->bot->reasonFor($state->withoutSecrets(), $seat, $action);

    expect($reasonFor($state, 0, $action))->toEqual(new Reason(ReasonKind::Danger, cityId: 'krakow'))
        ->and($reasonFor($state, 0, new Move(MoveKind::DriveOrFerry, 'helsinki')))->toBeNull()
        ->and($reasonFor($state, 1, $action))->toBeNull()
        ->and($reasonFor($state->with(actionsLeft: 3), 0, $action))->toBeNull();

    // A choice that was left to the easy bot forgets the plan.
    ($this->choose)($state->with(phase: Phase::Draw));
    expect($reasonFor($state, 0, $action))->toBeNull();
});

test('R13.4 R13.1 the bot answers, orders a Forecast and uses the pauses as an easy bot does', function (GameState $state) {
    $easy = new EasyBot($this->map)->choose($state->withoutSecrets(), 0, $this->engine->legalActions($state, 0), new Randomizer(new Mt19937(7)));

    expect(($this->choose)($state))->toEqual($easy);
})->with([
    'a question' => [fn () => turnFarFromTeam('riga', question: new Question(1, 0, new Move(MoveKind::ToPawn, 'guayaquil', pawn: 0)))],
    'a Forecast' => [fn () => turnFarFromTeam('riga', forecastSeat: 0, pieces: ['riga' => ['glass' => 3]])],
    'One Quiet Night before the infection step' => [fn () => turnFarFromTeam('riga', ['one-quiet-night', 'forecast'], phase: Phase::Spread)],
]);

test('R6.3 over the hand limit, the card that the team needs least goes, and no event', function () {
    $state = turnFarFromTeam('riga', [...array_slice(FIVE_OF_STATIC, 0, 4), 'porto', 'tunis', 'accra', 'one-quiet-night'], cured: [Fever::Glass], phase: Phase::Spread);

    expect(($this->choose)($state))->toEqual(new Discard('porto'))
        ->and(($this->reasonFor)($state, new Discard('porto')))->toEqual(new Reason(ReasonKind::Spare));
});

test('R6.3 over the hand limit with events only to spare, one is played and not thrown away', function () {
    $state = turnFarFromTeam('riga', [...array_slice(FIVE_OF_STATIC, 0, 4), 'forecast', 'one-quiet-night', 'airlift', 'government-grant'], phase: Phase::Spread);

    expect(($this->choose)($state))->toBeInstanceOf(PlayEvent::class);
});

test('R10.8 Resilient Population over the hand limit takes out the card that endangers most, from its own view of the deck', function () {
    $state = turnFarFromTeam(
        'riga',
        [...array_slice(FIVE_OF_STATIC, 0, 4), 'resilient-population', 'tunis', 'accra', 'dakar'],
        phase: Phase::Spread,
        infectionDiscard: ['havana', 'denver'],
        playerDeck: ['epidemic', 'cebu', 'busan', 'hanoi'],
        pieces: ['havana' => ['ember' => 1], 'denver' => ['ember' => 3, 'moss' => 3, 'glass' => 3, 'static' => 3]],
    );
    $action = new PlayEvent(Event::ResilientPopulation, cityId: 'denver');

    expect(($this->choose)($state))->toEqual($action)
        ->and(($this->reasonFor)($state, $action))->toEqual(new Reason(ReasonKind::Danger, cityId: 'denver'));
});
