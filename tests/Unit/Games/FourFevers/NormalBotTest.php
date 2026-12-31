<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Bots\EasyBot;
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

const CARDS_OF_STATIC = ['busan', 'cebu', 'hanoi', 'perth', 'sapporo'];

const CARDS_OF_GLASS = ['athens', 'dublin', 'porto', 'prague'];

/**
 * Seat 0 has the turn, and seat 1 is far away in Guayaquil. The roles change nothing unless a test says so. Every infection
 * card that is not in the discard pile is in the deck.
 */
function besideNoOne(string $cityId, array $cards = [], mixed ...$changes): GameState
{
    $discard = $changes['infectionDiscard'] ?? [];
    $cityIds = array_keys(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json')->cities);

    return MatchFixture::position([
        [Role::ContingencyPlanner, $cityId, $cards],
        [Role::Medic, 'guayaquil', []],
    ], ...$changes)->with(infectionDiscard: $discard, infectionDeck: array_values(array_diff($cityIds, $discard)));
}

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
    $this->bot = new NormalBot($this->map);

    // Everything the bot chooses in the position with ten different seeds, so that a lucky draw proves nothing.
    $this->choices = function (GameState $state, ?array $legalActions = null): array {
        $seat = $state->seatToAct();
        $legalActions ??= MatchFixture::engine()->legalActions($state, $seat);
        $choices = [];

        foreach (range(1, 10) as $seed) {
            $action = $this->bot->choose($state->withoutSecrets(), $seat, $legalActions, new Randomizer(new Mt19937($seed)));
            $choices[serialize($action)] = $action;
        }

        return array_values($choices);
    };

    $this->expectChoices = function (GameState $state, Action ...$expected): void {
        expect(($this->choices)($state))->toEqualCanonicalizing($expected);
    };
    $this->reasonFor = fn (GameState $state, Action $action): ?Reason => $this->bot->reasonFor($state->withoutSecrets(), $state->seatToAct(), $action);
});

test('R5.8 a cure comes before everything else in the turn, and has no reason', function () {
    $state = besideNoOne('goteborg', [...CARDS_OF_STATIC, 'airlift'], pieces: ['goteborg' => ['glass' => 3]]);
    $cure = new FindCure(Fever::Static, CARDS_OF_STATIC);

    ($this->expectChoices)($state, $cure);
    expect(($this->reasonFor)($state, $cure))->toBeNull();
});

test('R5.6 the bot treats a fever with three pieces before one with a single piece', function () {
    ($this->expectChoices)(besideNoOne('riga', pieces: ['riga' => ['moss' => 1, 'glass' => 3]]), new Treat(Fever::Glass));
});

test('R5.1 with the cards for a cure, the bot walks towards the station', function () {
    ($this->expectChoices)(
        besideNoOne('porto', CARDS_OF_STATIC),
        new Move(MoveKind::DriveOrFerry, 'dublin'),
        new Move(MoveKind::DriveOrFerry, 'marseille'),
    );
});

test('R5.7 the bot walks to a teammate to hand over a card', function () {
    $state = besideNoOne('helsinki', ['riga'])->withSeat(1, cityId: 'riga', cards: CARDS_OF_GLASS);

    ($this->expectChoices)($state, new Move(MoveKind::DriveOrFerry, 'riga'));
});

test('R5.7 a card goes to the seat that is closest to a cure', function (array $own, array $others, ShareKnowledge $expected) {
    $state = besideNoOne('riga', $own)->withSeat(1, cityId: 'riga', cards: $others);

    ($this->expectChoices)($state, $expected);
})->with([
    'taken' => [CARDS_OF_GLASS, ['riga'], new ShareKnowledge('riga', 1, 0)],
    'given' => [['riga'], CARDS_OF_GLASS, new ShareKnowledge('riga', 0, 1)],
]);

test('R5.2 the bot pays for a flight with a card of a cured fever, and walks when the team needs the card', function (array $cured, array $expected) {
    $state = besideNoOne('riga', array_slice(CARDS_OF_STATIC, 0, 4), cured: $cured, pieces: ['hanoi' => ['moss' => 3]]);

    ($this->expectChoices)($state, ...$expected);
})->with([
    'spare' => [[Fever::Static], [new Move(MoveKind::DirectFlight, 'hanoi')]],
    'needed' => [[], [new Move(MoveKind::DriveOrFerry, 'helsinki'), new Move(MoveKind::DriveOrFerry, 'krakow')]],
]);

test('R4.2 the bot stops when no action helps, although it can walk for free', function () {
    $state = besideNoOne('goteborg');

    ($this->expectChoices)($state, new Pass);
    expect(($this->reasonFor)($state, new Pass))->toEqual(new Reason(ReasonKind::NothingBetter));
});

test('R4.2 a role uses its own ability where it helps the team most, and another role does something else there', function (Role $role, GameState $state, Action $expected) {
    ($this->expectChoices)($state->withSeat(0, role: $role), $expected);
    expect(($this->choices)($state->withSeat(0, role: $role === Role::Scientist ? Role::Medic : Role::Scientist)))->not->toContainEqual($expected);
})->with(function () {
    $at = besideNoOne(...);

    return [
        'R11.1 an event is fetched' => [Role::ContingencyPlanner, $at('goteborg', playerDiscard: ['airlift']), new FetchEvent(Event::Airlift)],
        'R11.4 a teammate with the cards for a cure is moved to the station' => [
            Role::Dispatcher,
            $at('perth')->withSeat(1, cityId: 'helsinki', cards: CARDS_OF_STATIC),
            new Move(MoveKind::DriveOrFerry, 'goteborg', pawn: 1),
        ],
        // Riga is worth more than one of the three pieces, and less than all of them.
        'R11.6 all three pieces are taken before the bot goes to a city that is worse off' => [
            Role::Medic,
            $at('helsinki', pieces: ['helsinki' => ['glass' => 3], 'riga' => ['ember' => 3, 'moss' => 3, 'static' => 2, 'glass' => 1]]),
            new Treat(Fever::Glass),
        ],
        'R11.9 a station is built without a card' => [Role::OperationsExpert, $at('porto', CARDS_OF_STATIC), new BuildStation(null)],
        'R11.10 a spare card pays for a flight to another city' => [
            Role::OperationsExpert,
            $at('goteborg', ['riga'], cured: [Fever::Glass], pieces: ['perth' => ['static' => 3]]),
            new Move(MoveKind::StationFlight, 'perth', card: 'riga'),
        ],
        'R11.13 a card of another city is given' => [
            Role::Researcher,
            $at('tunis', ['riga'])->withSeat(1, cityId: 'tunis', cards: CARDS_OF_GLASS),
            new ShareKnowledge('riga', 0, 1),
        ],
        'R11.14 four cards are enough for a cure' => [
            Role::Scientist,
            $at('goteborg', CARDS_OF_GLASS),
            new FindCure(Fever::Glass, CARDS_OF_GLASS),
        ],
        'R11.11 the seat stays between two cities that are about to break out' => [
            Role::QuarantineSpecialist,
            $at('riga', ['hanoi'], cured: [Fever::Static], pieces: ['krakow' => ['glass' => 3], 'helsinki' => ['glass' => 3], 'hanoi' => ['static' => 3]]),
            new Pass,
        ],
    ];
});

test('R5.7 a giver and a receiver who are far from the city of the card both walk towards it', function (array $own, array $others) {
    $state = besideNoOne('marseille', $own)->withSeat(1, cityId: 'tunis', cards: $others);

    ($this->expectChoices)($state, new Move(MoveKind::DriveOrFerry, 'prague'));
})->with([
    'the giver' => [['riga'], CARDS_OF_GLASS],
    'the receiver' => [CARDS_OF_GLASS, ['riga']],
]);

test('R11.13 a Researcher walks straight to the teammate who needs the card', function () {
    $state = besideNoOne('marseille', ['riga'])->withSeat(0, role: Role::Researcher)->withSeat(1, cityId: 'alexandria', cards: CARDS_OF_GLASS);

    ($this->expectChoices)($state, new Move(MoveKind::DriveOrFerry, 'tunis'), new Move(MoveKind::DriveOrFerry, 'athens'));
});

test('R4.3 the seed of the match and the order of the decks change nothing, even when the bot could see them', function () {
    $compared = 0;

    foreach ([1, 2, 3] as $number) {
        foreach (MatchFixture::random($number) as $index => $transition) {
            $state = $transition->state;

            // Everyone sees the cards of a Forecast. One position in five is enough.
            if ($state->isOver() || $state->forecastSeat !== null || $index % 5 !== 0) {
                continue;
            }

            $other = $state->with(seed: 'another', playerDeck: array_reverse($state->playerDeck), infectionDeck: array_reverse($state->infectionDeck));
            $seat = $state->seatToAct();
            $legalActions = MatchFixture::engine()->legalActions($state, $seat);
            $choose = fn (GameState $seen): Action => $this->bot->choose($seen, $seat, $legalActions, new Randomizer(new Mt19937(7)));
            $choice = $choose($state);

            expect($choose($other))->toEqual($choice)
                ->and($legalActions)->toContainEqual($choice)
                ->and($this->bot->reasonFor($other, $seat, $choice))->toEqual($this->bot->reasonFor($state, $seat, $choice));
            $compared++;
        }
    }

    expect($compared)->toBeGreaterThan(20);
});

test('R13.4 without the trade that was declined, the bot chooses something else', function () {
    $state = besideNoOne('riga', ['riga'], pieces: ['riga' => ['moss' => 1]])->withSeat(1, cityId: 'riga', cards: CARDS_OF_GLASS);
    $trade = new ShareKnowledge('riga', 0, 1);
    $legalActions = MatchFixture::engine()->legalActions($state, 0);

    expect(($this->choices)($state, $legalActions))->toEqual([$trade])
        ->and(($this->choices)($state, array_values(array_filter($legalActions, fn (Action $action) => ! $action instanceof ShareKnowledge))))->toEqual([new Treat(Fever::Moss)]);
});

test('R13.4 R13.1 the bot answers, orders a Forecast and uses the pauses as an easy bot does', function (GameState $state) {
    $seat = $state->seatToAct();
    $legalActions = MatchFixture::engine()->legalActions($state, $seat);
    $choose = fn (NormalBot|EasyBot $bot): Action => $bot->choose($state->withoutSecrets(), $seat, $legalActions, new Randomizer(new Mt19937(7)));

    expect($choose($this->bot))->toEqual($choose(new EasyBot($this->map)));
})->with(function () {
    $at = fn (array $cards, mixed ...$changes): GameState => besideNoOne('riga', $cards, ...$changes);

    return [
        'a question' => [$at([], question: new Question(1, 0, new Move(MoveKind::ToPawn, 'guayaquil', pawn: 0)))],
        'a Forecast' => [$at([], forecastSeat: 0, pieces: ['riga' => ['glass' => 3]])],
        'One Quiet Night before the infection step' => [$at(['one-quiet-night', 'forecast'], phase: Phase::Spread)],
        'Resilient Population' => [$at(['resilient-population'], phase: Phase::Draw, infectionDiscard: ['denver', 'riga'], pieces: ['riga' => ['glass' => 3]])],
        'a pause without a use for the events' => [$at(['airlift', 'forecast'], phase: Phase::Draw)],
    ];
});

test('R10.2 in its actions the bot keeps the events that are for the pauses', function () {
    $state = besideNoOne('riga', ['forecast', 'one-quiet-night', 'resilient-population'], infectionDiscard: ['prague'], pieces: ['prague' => ['glass' => 3]]);

    foreach (($this->choices)($state) as $action) {
        expect($action)->toBeInstanceOf(Move::class);
    }
});

test('R6.3 over the hand limit, the card that the team needs least goes, and no event', function () {
    $state = besideNoOne('riga', [...array_slice(CARDS_OF_STATIC, 0, 4), 'porto', 'tunis', 'accra', 'one-quiet-night'], cured: [Fever::Glass], phase: Phase::Spread);

    ($this->expectChoices)($state, new Discard('porto'));
    expect(($this->reasonFor)($state, new Discard('porto')))->toEqual(new Reason(ReasonKind::Spare));
});

test('R6.3 over the hand limit with events only to spare, one is played and not thrown away', function () {
    // Every card but the events is one of four for a cure.
    $state = besideNoOne('riga', [...array_slice(CARDS_OF_STATIC, 0, 4), 'forecast', 'one-quiet-night', 'airlift', 'government-grant'], phase: Phase::Spread);

    foreach (($this->choices)($state) as $action) {
        expect($action)->toBeInstanceOf(PlayEvent::class);
    }
});

test('R6.3 over the hand limit without an event that can be played, a card is discarded all the same', function () {
    $state = besideNoOne('riga', [...CARDS_OF_STATIC, 'tunis', 'forecast', 'airlift'], phase: Phase::Spread);
    $discards = MatchFixture::legal($state, Discard::class);

    $events = [new Discard('airlift'), new Discard('forecast')];

    expect(($this->choices)($state, $discards))->toEqual([new Discard('tunis')])
        // Events are worth the same, so chance picks between them.
        ->and(($this->choices)($state, $events))->toEqualCanonicalizing($events);
});

test('R10.8 Resilient Population over the hand limit takes out the city that is worst off', function () {
    $state = besideNoOne(
        'riga',
        [...array_slice(CARDS_OF_STATIC, 0, 4), 'resilient-population', 'tunis', 'accra', 'dakar'],
        phase: Phase::Spread,
        infectionDiscard: ['havana', 'denver'],
        pieces: ['havana' => ['ember' => 1], 'denver' => ['ember' => 3, 'moss' => 3, 'glass' => 3, 'static' => 3]],
    );
    $action = new PlayEvent(Event::ResilientPopulation, cityId: 'denver');

    ($this->expectChoices)($state, $action);
    expect(($this->reasonFor)($state, $action))->toEqual(new Reason(ReasonKind::Danger, cityId: 'denver'));
});

test('the reason is the part of the position that an action helps most', function (GameState $state, Action $action, ?Reason $expected) {
    expect(($this->reasonFor)($state, $action))->toEqual($expected);
})->with(function () {
    $at = besideNoOne(...);
    $beside = $at('riga', ['riga'])->withSeat(1, cityId: 'riga', cards: CARDS_OF_GLASS);

    return [
        'a city that is treated' => [$at('riga', pieces: ['riga' => ['glass' => 1], 'denver' => ['ember' => 3]]), new Treat(Fever::Glass), new Reason(ReasonKind::Danger, cityId: 'riga')],
        'a city that is not reached yet' => [$at('riga', pieces: ['prague' => ['glass' => 3]]), new Move(MoveKind::DriveOrFerry, 'krakow'), new Reason(ReasonKind::Danger, cityId: 'prague')],
        'a card that is given' => [$beside, new ShareKnowledge('riga', 0, 1), new Reason(ReasonKind::Cure, fever: Fever::Glass)],
        'a walk to the station' => [$at('helsinki', CARDS_OF_STATIC), new Move(MoveKind::DriveOrFerry, 'goteborg'), new Reason(ReasonKind::Cure, fever: Fever::Static)],
        'an event that is fetched' => [$at('riga', playerDiscard: ['airlift']), new FetchEvent(Event::Airlift), new Reason(ReasonKind::Event)],
        'One Quiet Night' => [$at('riga', ['one-quiet-night'], phase: Phase::Spread), new PlayEvent(Event::OneQuietNight), new Reason(ReasonKind::Danger)],
        'Forecast' => [$at('riga', ['forecast'], phase: Phase::Spread), new PlayEvent(Event::Forecast), new Reason(ReasonKind::Danger)],
        'Resilient Population in a city without pieces' => [$at('riga', ['resilient-population'], phase: Phase::Draw, infectionDiscard: ['denver']), new PlayEvent(Event::ResilientPopulation, cityId: 'denver'), new Reason(ReasonKind::Danger, cityId: 'denver')],
        'none for a pause' => [$at('riga', phase: Phase::Draw), new GoOn, null],
        'none for an answer' => [$at('riga', question: new Question(1, 0, new Move(MoveKind::ToPawn, 'guayaquil', pawn: 0))), new Answer(true), null],
        'none for an action that helps nothing' => [$at('riga', pieces: ['riga' => ['glass' => 3]]), new Move(MoveKind::DriveOrFerry, 'krakow'), null],
    ];
});

test('a reason is written with its kind, and with a city or a fever only when it has one', function (Reason $reason, array $expected) {
    expect($reason->toArray())->toBe($expected);
})->with([
    [new Reason(ReasonKind::Danger, cityId: 'riga'), ['kind' => 'danger', 'cityId' => 'riga']],
    [new Reason(ReasonKind::Danger), ['kind' => 'danger']],
    [new Reason(ReasonKind::Cure, fever: Fever::Ember), ['kind' => 'cure', 'fever' => 'ember']],
    [new Reason(ReasonKind::Spare), ['kind' => 'spare']],
    [new Reason(ReasonKind::Event), ['kind' => 'event']],
    [new Reason(ReasonKind::NothingBetter), ['kind' => 'nothing-better']],
]);
