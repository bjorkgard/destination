<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Bots\EasyBot;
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

const FIVE_STATIC = ['busan', 'cebu', 'hanoi', 'perth', 'sapporo'];

const SIX_STATIONS = ['goteborg', 'busan', 'cebu', 'hanoi', 'perth', 'sapporo'];

beforeEach(function () {
    $this->bot = new EasyBot(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json'));

    // Seat 0 has the turn, and seat 1 is far away in Guayaquil. The roles change nothing unless a test says so.
    $this->position = fn (string $cityId, array $cards = [], mixed ...$changes): GameState => MatchFixture::position([
        [Role::QuarantineSpecialist, $cityId, $cards],
        [Role::Medic, 'guayaquil', []],
    ], ...$changes);

    // Everything the bot chooses in the position with thirty different seeds, so that a lucky draw proves nothing.
    $this->choices = function (GameState $state, ?array $legalActions = null): array {
        $seat = $state->seatToAct();
        $legalActions ??= MatchFixture::engine()->legalActions($state, $seat);
        $choices = [];

        foreach (range(1, 30) as $seed) {
            $action = $this->bot->choose($state->withoutSecrets(), $seat, $legalActions, new Randomizer(new Mt19937($seed)));
            $choices[serialize($action)] = $action;
        }

        ksort($choices);

        return array_values($choices);
    };

    $this->expectChoices = function (GameState $state, Action ...$expected): void {
        expect(($this->choices)($state))->toEqualCanonicalizing($expected);
    };
});

test('R13.4 a bot that is asked says yes', function () {
    $state = ($this->position)('riga')->with(question: new Question(1, 0, new Move(MoveKind::ToPawn, 'guayaquil', pawn: 0)));

    ($this->expectChoices)($state, new Answer(true));
});

test('R10.5 a Forecast is put in order with the fewest pieces first, and equal ones by chance', function () {
    $state = ($this->position)(
        'riga',
        forecastSeat: 0,
        infectionDeck: ['riga', 'tunis', 'busan', 'denver', 'cebu', 'hanoi', 'athens'],
        pieces: ['riga' => ['glass' => 3], 'tunis' => ['moss' => 1, 'glass' => 1], 'denver' => ['ember' => 1]],
    );

    $orders = array_map(fn (OrderForecast $action) => $action->cards, ($this->choices)($state));

    expect(array_unique(array_map(fn (array $cards) => implode(' ', array_slice($cards, 3)), $orders)))->toBe(['denver tunis riga'])
        ->and(count($orders))->toBeGreaterThan(1);
});

test('R6.3 over the hand limit, an event that fits is played', function (array $changes, array $cards, PlayEvent $expected) {
    ($this->expectChoices)(($this->position)('porto', $cards, ...$changes), $expected);
})->with([
    'One Quiet Night' => [['phase' => Phase::Spread], ['riga', 'tunis', 'accra', 'dakar', 'denver', 'busan', 'cebu', 'one-quiet-night'], new PlayEvent(Event::OneQuietNight)],
    'Government Grant' => [['phase' => Phase::Spread], ['riga', 'tunis', 'accra', 'dakar', 'denver', 'busan', 'cebu', 'government-grant'], new PlayEvent(Event::GovernmentGrant, cityId: 'porto')],
    'Airlift' => [['phase' => Phase::Spread], ['riga', 'tunis', ...FIVE_STATIC, 'airlift'], new PlayEvent(Event::Airlift, cityId: 'goteborg')],
]);

test('R6.3 over the hand limit, the first to go is an event without a use, then a card of a cured fever, then one of the rarest colour', function (array $cards, array $cured, array $expected) {
    $state = ($this->position)('goteborg', $cards, phase: Phase::Spread, cured: $cured);

    ($this->expectChoices)($state, ...array_map(fn (string $card) => new Discard($card), $expected));
})->with([
    'events' => [['riga', 'porto', 'tunis', 'accra', 'dakar', 'denver', 'airlift', 'government-grant'], [Fever::Glass], ['airlift', 'government-grant']],
    'a cured fever' => [['riga', 'porto', 'athens', 'tunis', 'accra', 'dakar', 'luanda', 'denver'], [Fever::Glass], ['riga', 'porto', 'athens']],
    'the rarest colour' => [['riga', 'porto', 'athens', 'tunis', 'accra', 'dakar', 'denver', 'havana'], [Fever::Static], ['denver', 'havana']],
]);

test('R13.1 at the pause before the infection step, One Quiet Night comes before Forecast, and none is played on top of a quiet night', function (array $cards, int $quietNights, Action $expected) {
    ($this->expectChoices)(($this->position)('riga', $cards, phase: Phase::Spread, quietNights: $quietNights), $expected);
})->with([
    'One Quiet Night' => [['forecast', 'one-quiet-night'], 0, new PlayEvent(Event::OneQuietNight)],
    'Forecast' => [['forecast'], 0, new PlayEvent(Event::Forecast)],
    'after a quiet night' => [['forecast', 'one-quiet-night'], 1, new GoOn],
    'no event' => [['riga'], 0, new GoOn],
]);

test('R13.1 at the other pauses the bot goes on and keeps its events', function (Phase $phase) {
    ($this->expectChoices)(($this->position)('porto', ['forecast', 'one-quiet-night', 'airlift', 'government-grant'], phase: $phase, infectionCardsLeft: 1, epidemicsLeft: 1), new GoOn);
})->with([Phase::Draw, Phase::Intensify, Phase::SecondEpidemic, Phase::InfectionCard]);

test('R10.8 Resilient Population takes out the city with the most pieces, at any pause', function (Phase $phase) {
    $state = ($this->position)(
        'porto',
        ['resilient-population'],
        phase: $phase,
        infectionDiscard: ['denver', 'riga', 'busan'],
        pieces: ['denver' => ['ember' => 1], 'riga' => ['glass' => 1, 'moss' => 1], 'athens' => ['glass' => 3]],
    );

    ($this->expectChoices)($state, new PlayEvent(Event::ResilientPopulation, cityId: 'riga'));
})->with([Phase::Draw, Phase::Intensify, Phase::Spread]);

test('R5.8 a cure comes before everything else in the turn', function () {
    $state = ($this->position)('goteborg', [...FIVE_STATIC, 'airlift'], pieces: ['goteborg' => ['glass' => 3]]);

    ($this->expectChoices)($state, new FindCure(Fever::Static, FIVE_STATIC));
});

test('R5.1 with the cards for a cure, the bot moves towards the nearest station', function (array $stations, array $expected) {
    $state = ($this->position)('porto', FIVE_STATIC, stations: $stations, pieces: ['porto' => ['glass' => 2], 'dublin' => ['glass' => 3]]);

    ($this->expectChoices)($state, ...array_map(fn (string $cityId) => new Move(MoveKind::DriveOrFerry, $cityId), $expected));
})->with([
    'three links away, on two ways' => [['goteborg'], ['dublin', 'marseille']],
    'two links away' => [['goteborg', 'tunis'], ['casablanca', 'marseille']],
]);

test('R10.4 with the cards for a cure, the bot plays Airlift to a station', function () {
    $state = ($this->position)('porto', [...FIVE_STATIC, 'airlift'], stations: ['goteborg', 'cebu'], pieces: ['porto' => ['glass' => 2]]);

    ($this->expectChoices)($state, new PlayEvent(Event::Airlift, cityId: 'goteborg'), new PlayEvent(Event::Airlift, cityId: 'cebu'));
});

test('R5.6 on its way to a cure the bot stops for a city with three pieces', function () {
    $state = ($this->position)('porto', [...FIVE_STATIC, 'airlift'], pieces: ['porto' => ['glass' => 3, 'moss' => 2]]);

    ($this->expectChoices)($state, new Treat(Fever::Glass));
});

test('R5.8 R11.14 the bot counts the cards that its own role needs, and only of a fever without a cure', function (Role $role, array $cards, array $cured, Action $expected) {
    // On the way to a station the two pieces are left.
    $state = ($this->position)('riga', $cards, cured: $cured, pieces: ['riga' => ['glass' => 2]])->withSeat(0, role: $role);

    ($this->expectChoices)($state, $expected);
})->with([
    'four for a Scientist' => [Role::Scientist, array_slice(FIVE_STATIC, 1), [], new Move(MoveKind::DriveOrFerry, 'helsinki')],
    'four for another role' => [Role::Researcher, array_slice(FIVE_STATIC, 1), [], new Treat(Fever::Glass)],
    'five of a cured fever' => [Role::Researcher, FIVE_STATIC, [Fever::Static], new Treat(Fever::Glass)],
]);

test('R5.6 two or three pieces are treated before a card is shared or a station built, the most first', function (array $pieces, Fever $expected) {
    $state = ($this->position)('porto', ['porto'], pieces: ['porto' => $pieces])->withSeat(1, cityId: 'porto', cards: ['riga']);

    ($this->expectChoices)($state, new Treat($expected));
})->with([
    'two' => [['moss' => 1, 'glass' => 2], Fever::Glass],
    'three' => [['moss' => 3, 'glass' => 2], Fever::Moss],
]);

test('R5.7 a card is shared when the receiver then has more of its colour than the giver had', function (array $own, array $others, Action $expected) {
    $state = ($this->position)('riga', $own, pieces: ['riga' => ['moss' => 1]])->withSeat(1, cityId: 'riga', cards: $others);

    ($this->expectChoices)($state, $expected);
})->with([
    'given' => [['riga', 'porto'], ['athens', 'dublin'], new ShareKnowledge('riga', 0, 1)],
    'taken' => [['athens', 'dublin'], ['riga', 'porto'], new ShareKnowledge('riga', 1, 0)],
    'not for as many' => [['riga', 'porto'], ['athens', 'tunis'], new Treat(Fever::Moss)],
    'with room for one' => [['riga'], ['athens', 'tunis', 'accra', 'dakar', 'denver', 'havana'], new ShareKnowledge('riga', 0, 1)],
    'not to a full hand' => [['riga'], ['athens', 'tunis', 'accra', 'dakar', 'denver', 'havana', 'houston'], new Treat(Fever::Moss)],
]);

test('R5.7 a card of a cured fever is not shared', function () {
    $state = ($this->position)('riga', ['riga', 'porto'], cured: [Fever::Glass], pieces: ['riga' => ['moss' => 1]])->withSeat(1, cityId: 'riga', cards: ['athens', 'dublin']);

    ($this->expectChoices)($state, new Treat(Fever::Moss));
});

test('R5.7 R5.5 a card is shared before a station is built', function () {
    // Porto is three links from the station, and the card of Porto pays for either.
    $state = ($this->position)('porto', ['porto', 'riga'], pieces: ['porto' => ['moss' => 1]])->withSeat(1, cityId: 'porto', cards: ['athens', 'dublin']);

    expect(MatchFixture::engine()->legalActions($state, 0))->toContainEqual(new BuildStation(null), new ShareKnowledge('porto', 0, 1));
    ($this->expectChoices)($state, new ShareKnowledge('porto', 0, 1));
});

test('R13.4 without the trade that was declined, the bot chooses something else', function () {
    $state = ($this->position)('riga', ['riga', 'porto'], pieces: ['riga' => ['moss' => 1]])->withSeat(1, cityId: 'riga', cards: ['athens', 'dublin']);
    $legalActions = array_values(array_filter(
        MatchFixture::engine()->legalActions($state, 0),
        fn (Action $action) => ! $action instanceof ShareKnowledge,
    ));

    expect(($this->choices)($state, $legalActions))->toEqual([new Treat(Fever::Moss)]);
});

test('R5.5 R10.6 a station is built when the nearest is three links away and one is left', function (string $cityId, array $cards, array $stations, Action $expected) {
    $state = ($this->position)($cityId, $cards, stations: $stations, pieces: [$cityId => ['moss' => 1]]);

    ($this->expectChoices)($state, $expected);
})->with([
    'with the card' => ['porto', ['porto'], ['goteborg'], new BuildStation(null)],
    'with Government Grant' => ['porto', ['government-grant'], ['goteborg'], new PlayEvent(Event::GovernmentGrant, cityId: 'porto')],
    'not two links away' => ['riga', ['riga', 'government-grant'], ['goteborg'], new Treat(Fever::Moss)],
    'not with one of two stations near' => ['porto', ['porto', 'government-grant'], ['goteborg', 'tunis'], new Treat(Fever::Moss)],
    'with the last one' => ['porto', ['porto'], array_slice(SIX_STATIONS, 0, 5), new BuildStation(null)],
    'not with all six out' => ['porto', ['porto', 'government-grant'], SIX_STATIONS, new Treat(Fever::Moss)],
]);

test('R5.1 R5.4 the bot drives or shuttles towards the city that is worst off for its distance', function (string $from, array $pieces, array $stations, Move $expected) {
    // The card of Prague would pay for a flight, but the easy bot never takes one.
    ($this->expectChoices)(($this->position)($from, ['prague'], stations: $stations, pieces: $pieces), $expected);
})->with([
    'three pieces two links away before one piece next door' => ['riga', ['prague' => ['glass' => 3], 'helsinki' => ['glass' => 1]], ['goteborg'], new Move(MoveKind::DriveOrFerry, 'krakow')],
    'two pieces next door before three pieces three links away' => ['riga', ['athens' => ['glass' => 3], 'helsinki' => ['glass' => 2]], ['goteborg'], new Move(MoveKind::DriveOrFerry, 'helsinki')],
    'by way of a station' => ['goteborg', ['busan' => ['static' => 1]], ['goteborg', 'cebu'], new Move(MoveKind::ShuttleFlight, 'cebu')],
]);

test('R11.4 a bot that may move the other pawn moves its own', function () {
    // Seat 1 stands next to La Paz.
    $state = ($this->position)('riga', pieces: ['la-paz' => ['ember' => 3]])->withSeat(0, role: Role::Dispatcher);

    foreach (($this->choices)($state) as $action) {
        expect([$action->kind, $action->pawn])->toBe([MoveKind::DriveOrFerry, null]);
    }
});

test('R4.2 with nothing to do the bot passes, and leaves alone what an easy bot never does', function (Role $role, array $cards) {
    $state = ($this->position)('goteborg', $cards, playerDiscard: ['forecast'])->withSeat(0, role: $role);

    ($this->expectChoices)($state, new Pass);
})->with([
    'events in hand' => [Role::QuarantineSpecialist, ['airlift', 'one-quiet-night', 'resilient-population']],
    'an event to fetch' => [Role::ContingencyPlanner, []],
    'other pawns to move' => [Role::Dispatcher, ['riga']],
    'a flight from the station' => [Role::OperationsExpert, ['riga']],
]);

test('R4.3 the same position and seed give the same legal choice', function () {
    $random = fn () => new Randomizer(new Mt19937(7));

    foreach (MatchFixture::random(1) as $transition) {
        $state = $transition->state;

        if (! $state->isOver()) {
            $legalActions = MatchFixture::engine()->legalActions($state, $state->seatToAct());
            $choose = fn () => $this->bot->choose($state->withoutSecrets(), $state->seatToAct(), $legalActions, $random());

            expect($choose())->toEqual($choose())
                ->and($legalActions)->toContainEqual($choose());
        }
    }
});
