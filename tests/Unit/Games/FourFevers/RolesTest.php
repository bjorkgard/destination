<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    // The legal actions of one kind.
    // Ask, and let the other player say yes.
    $this->agreed = fn (GameState $state, int $seat, Action $action, int $askedSeat): Transition => $this->engine->apply(
        $this->engine->apply($state, $seat, $action)->state,
        $askedSeat,
        new Answer(true),
    );

    // Turn the first of these infection cards, or draw an Epidemic card that takes the last of them.
    $this->infect = fn (GameState $state, string ...$deck): Transition => $this->engine->apply(
        $state->with(phase: Phase::InfectionCard, infectionCardsLeft: 2, infectionDeck: $deck, infectionDiscard: []),
        $state->activeSeat,
        new GoOn,
    );
    $this->epidemic = fn (GameState $state, string ...$deck): Transition => $this->engine->apply(
        $state->with(phase: Phase::Draw, playerDeck: ['tunis', 'epidemic'], infectionDeck: $deck, infectionDiscard: []),
        $state->activeSeat,
        new GoOn,
    );
});

test('R11.1 R11.2 the Contingency Planner fetches an event, which is not counted in the hand and leaves the match when it is played', function () {
    $hand = ['riga', 'cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'havana'];
    $state = MatchFixture::position(
        [[Role::ContingencyPlanner, 'porto', $hand], [Role::Scientist, 'perth', []]],
        playerDiscard: ['accra', 'airlift', 'one-quiet-night', 'perth'],
    );

    $fetched = $this->engine->apply($state, 0, new FetchEvent(Event::OneQuietNight));

    expect(MatchFixture::legal($state, FetchEvent::class))->toEqual([new FetchEvent(Event::Airlift), new FetchEvent(Event::OneQuietNight)])
        ->and($fetched->events)->toEqual([new GameEvent('event_stored', ['seat' => 0, 'event' => 'one-quiet-night'])]);
    expect($fetched->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: ['accra', 'airlift', 'perth'])
        ->withSeat(0, storedEvent: Event::OneQuietNight));
    expect($this->engine->legalActions($fetched->state, 0))->toContainEqual(new Pass);

    $played = $this->engine->apply($fetched->state, 0, new PlayEvent(Event::OneQuietNight));

    expect($played->events)->toEqual([new GameEvent('event_played', ['seat' => 0, 'event' => 'one-quiet-night', 'leftMatch' => true])]);
    expect($played->state)->toEqual($fetched->state->with(quietNights: 1)->withSeat(0, storedEvent: null));
    MatchFixture::refuses($played->state, 0, new PlayEvent(Event::OneQuietNight), new FetchEvent(Event::OneQuietNight));
});

test('R11.1 an event that the role card has no room for, or that is not there to fetch, is refused', function (Role $role, array $discard, ?Event $stored) {
    $state = MatchFixture::position([[$role, 'porto', ['airlift']], [Role::Scientist, 'perth', ['airlift']]], playerDiscard: $discard)
        ->withSeat(0, storedEvent: $stored);

    expect(MatchFixture::legal($state, FetchEvent::class))->toBe([]);
    MatchFixture::refuses($state, 0, new FetchEvent(Event::Forecast));
})->with([
    'the role card is full' => [Role::ContingencyPlanner, ['forecast'], Event::OneQuietNight],
    'only city cards were discarded' => [Role::ContingencyPlanner, ['riga', 'cebu'], null],
    'another role' => [Role::Researcher, ['forecast'], null],
]);

test('R11.4 R11.5 the Dispatcher in seat 1 moves the own pawn at once, and asks before the pawn of seat 0 is moved to the same city', function () {
    $state = MatchFixture::position([[Role::Scientist, 'goteborg', []], [Role::Dispatcher, 'goteborg', []]], activeSeat: 1);
    $own = new Move(MoveKind::DriveOrFerry, 'rotterdam');
    $other = new Move(MoveKind::DriveOrFerry, 'rotterdam', pawn: 0);

    $moved = $this->engine->apply($state, 1, $own);
    $asked = $this->engine->apply($state, 1, $other);

    expect($moved->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 1, 'from' => 'goteborg', 'to' => 'rotterdam', 'kind' => 'drive-or-ferry', 'link' => 'land', 'card' => null]),
    ]);
    expect($moved->state)->toEqual($state->with(actionsLeft: 3)->withSeat(1, cityId: 'rotterdam'));
    expect($asked->events)->toEqual([
        new GameEvent('move_asked', ['seat' => 1, 'askedSeat' => 0, 'kind' => 'drive-or-ferry', 'cityId' => 'rotterdam', 'card' => null]),
    ]);
    expect($asked->state)->toEqual($state->with(question: new Question(1, 0, $other)));
});

dataset('ways of the Dispatcher', [
    'drive or ferry' => [MoveKind::DriveOrFerry, 'reykjavik', 'sea', null],
    'direct flight' => [MoveKind::DirectFlight, 'accra', null, 'accra'],
    'charter flight' => [MoveKind::CharterFlight, 'hanoi', null, 'goteborg'],
    'shuttle flight' => [MoveKind::ShuttleFlight, 'perth', null, null],
    'to another pawn' => [MoveKind::ToPawn, 'cebu', null, null],
]);

test('R11.3 R11.4 R11.5 R13.4 the Dispatcher moves another pawn after a yes and pays with their own cards, and a no costs nothing', function (MoveKind $kind, string $to, ?string $link, ?string $card) {
    $state = MatchFixture::position([
        [Role::Dispatcher, 'riga', ['accra', 'airlift', 'goteborg']],
        [Role::Scientist, 'goteborg', ['accra', 'goteborg']],
        [Role::Researcher, 'cebu', []],
    ], stations: ['goteborg', 'perth'], playerDiscard: ['tunis']);
    $move = new Move($kind, $to, pawn: 1);

    $asked = $this->engine->apply($state, 0, $move);

    expect($asked->events)->toEqual([
        new GameEvent('move_asked', ['seat' => 0, 'askedSeat' => 1, 'kind' => $kind->value, 'cityId' => $to, 'card' => $card]),
    ]);
    expect($asked->state)->toEqual($state->with(question: new Question(0, 1, $move)));
    expect($this->engine->legalActions($asked->state, 0))->toBe([])
        ->and($this->engine->legalActions($asked->state, 1))->toEqual([new Answer(true), new Answer(false)])
        ->and($this->engine->legalActions($asked->state, 2))->toBe([]);

    $refused = $this->engine->apply($asked->state, 1, new Answer(false));

    expect($refused->events)->toEqual([new GameEvent('move_refused', ['seat' => 1])]);
    expect($refused->state)->toEqual($state);

    $agreed = $this->engine->apply($asked->state, 1, new Answer(true));

    expect($agreed->events)->toEqual([new GameEvent('pawn_moved_by_other', [
        'seat' => 1, 'movedBy' => 0, 'from' => 'goteborg', 'to' => $to, 'kind' => $kind->value, 'link' => $link, 'card' => $card,
    ])]);
    expect($agreed->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: $card === null ? ['tunis'] : ['tunis', $card])
        ->withSeat(0, cards: array_values(array_diff(['accra', 'airlift', 'goteborg'], [$card])))
        ->withSeat(1, cityId: $to));
})->with('ways of the Dispatcher');

test('R11.3 R11.4 the Dispatcher moves the own pawn in each way without asking', function (MoveKind $kind, string $to, ?string $link, ?string $card) {
    $state = MatchFixture::position([
        [Role::Dispatcher, 'goteborg', ['accra', 'goteborg']],
        [Role::Scientist, 'cebu', []],
    ], stations: ['goteborg', 'perth']);

    $transition = $this->engine->apply($state, 0, new Move($kind, $to));

    expect($transition->events)->toEqual([
        new GameEvent('pawn_moved', ['seat' => 0, 'from' => 'goteborg', 'to' => $to, 'kind' => $kind->value, 'link' => $link, 'card' => $card]),
    ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: array_filter([$card]))
        ->withSeat(0, cityId: $to, cards: array_values(array_diff(['accra', 'goteborg'], [$card]))));
})->with('ways of the Dispatcher');

test('R11.3 R11.4 R11.5 a move of a pawn that the rules do not allow is refused', function (Role $role, array $cards, Move $move) {
    $state = MatchFixture::position([
        [$role, 'riga', $cards],
        [Role::Scientist, 'goteborg', ['accra', 'goteborg']],
        [Role::Medic, 'cebu', []],
    ], stations: ['goteborg', 'perth']);

    MatchFixture::refuses($state, 0, $move);
})->with([
    'R11.3 to a city where no pawn stands' => [Role::Dispatcher, [], new Move(MoveKind::ToPawn, 'hanoi', pawn: 1)],
    'R11.3 to the city where the pawn stands' => [Role::Dispatcher, [], new Move(MoveKind::ToPawn, 'goteborg', pawn: 1)],
    'R11.3 the own pawn to its own city' => [Role::Dispatcher, [], new Move(MoveKind::ToPawn, 'riga')],
    'R11.3 by another role' => [Role::Researcher, [], new Move(MoveKind::ToPawn, 'cebu')],
    'R11.4 with the direct flight card of the pawn\'s owner' => [Role::Dispatcher, [], new Move(MoveKind::DirectFlight, 'accra', pawn: 1)],
    'R11.4 with the charter flight card of the pawn\'s owner' => [Role::Dispatcher, [], new Move(MoveKind::CharterFlight, 'hanoi', pawn: 1)],
    'R11.4 a charter flight for the card of the Dispatcher\'s own city' => [Role::Dispatcher, ['riga'], new Move(MoveKind::CharterFlight, 'hanoi', pawn: 1)],
    'R11.4 a drive from the Dispatcher\'s own city' => [Role::Dispatcher, [], new Move(MoveKind::DriveOrFerry, 'krakow', pawn: 1)],
    'R11.4 a shuttle flight from a city without a station' => [Role::Dispatcher, [], new Move(MoveKind::ShuttleFlight, 'perth', pawn: 2)],
    'R11.4 a pawn that is not in the match' => [Role::Dispatcher, [], new Move(MoveKind::DriveOrFerry, 'rotterdam', pawn: 3)],
    'R11.4 by another role' => [Role::Researcher, [], new Move(MoveKind::DriveOrFerry, 'rotterdam', pawn: 1)],
]);

test('R11.5 the Dispatcher takes no other action with another pawn', function () {
    $state = MatchFixture::position(
        [[Role::Dispatcher, 'riga', ['porto']], [Role::Scientist, 'porto', []], [Role::Medic, 'porto', []]],
        pieces: ['porto' => ['glass' => 1]],
    );

    MatchFixture::refuses($state, 0, new Treat(Fever::Glass), new BuildStation(null), new ShareKnowledge('porto', 0, 1), new ShareKnowledge('porto', 1, 2));
});

test('R11.6 the Medic takes away all pieces of one fever that is not cured', function () {
    $state = MatchFixture::position(
        [[Role::Medic, 'porto', []], [Role::Scientist, 'perth', []]],
        pieces: ['porto' => ['glass' => 3, 'moss' => 2], 'riga' => ['glass' => 1]],
    );

    $transition = $this->engine->apply($state, 0, new Treat(Fever::Glass));

    expect($transition->events)->toEqual([new GameEvent('fever_treated', ['seat' => 0, 'cityId' => 'porto', 'fever' => 'glass', 'pieces' => 3])]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 3, pieces: ['porto' => ['moss' => 2], 'riga' => ['glass' => 1]]));
    MatchFixture::refuses($transition->state, 0, new Treat(Fever::Glass));
});

test('R11.7 the pieces of cured fevers vanish where the Medic arrives, on anyone\'s turn, and those of others stay', function (Role $mover, Action $action, array $rest, array $types, bool $isEradicated) {
    // Seat 0 has the turn, and the Medic in seat 1 comes to Porto. In the first case it is the Medic's own turn.
    $isOwnMove = $mover === Role::Medic;
    $medic = $isOwnMove ? 0 : 1;
    $state = MatchFixture::position(
        [[$mover, 'marseille', ['airlift']], [$isOwnMove ? Role::Scientist : Role::Medic, 'marseille', []]],
        pieces: ['porto' => ['glass' => 3, 'moss' => 2, 'ember' => 1], ...$rest],
        cured: [Fever::Glass],
    );

    $transition = $this->engine->apply($state, 0, $action);

    if (! $isOwnMove) {
        expect($transition->state->pieces)->toBe($state->pieces);

        $transition = $this->engine->apply($transition->state, 1, new Answer(true));
    }

    expect(array_column($transition->events, 'type'))->toBe($types)
        ->and($transition->events)->toContainEqual(new GameEvent('medic_cleared', ['seat' => $medic, 'cityId' => 'porto', 'fever' => 'glass', 'pieces' => 3]))
        ->and($transition->state->pieces)->toBe(['porto' => ['moss' => 2, 'ember' => 1], ...$rest])
        ->and($transition->state->isEradicated(Fever::Glass))->toBe($isEradicated);
})->with([
    'by the own move' => [Role::Medic, new Move(MoveKind::DriveOrFerry, 'porto'), ['riga' => ['glass' => 1]], ['pawn_moved', 'medic_cleared'], false],
    'by the Dispatcher' => [Role::Dispatcher, new Move(MoveKind::DriveOrFerry, 'porto', pawn: 1), ['riga' => ['glass' => 1]], ['pawn_moved_by_other', 'medic_cleared'], false],
    'by Airlift' => [Role::Scientist, new PlayEvent(Event::Airlift, pawn: 1, cityId: 'porto'), ['riga' => ['glass' => 1]], ['event_played', 'pawn_moved_by_other', 'medic_cleared'], false],
    'with the last pieces of the fever' => [Role::Medic, new Move(MoveKind::DriveOrFerry, 'porto'), [], ['pawn_moved', 'medic_cleared', 'fever_eradicated'], true],
]);

test('R11.7 another role that arrives clears nothing', function () {
    $state = MatchFixture::position(
        [[Role::Scientist, 'marseille', []], [Role::Medic, 'marseille', []]],
        pieces: ['porto' => ['glass' => 3]],
        cured: [Fever::Glass],
    );

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::DriveOrFerry, 'porto'));

    expect(array_column($transition->events, 'type'))->toBe(['pawn_moved'])
        ->and($transition->state->pieces)->toBe(['porto' => ['glass' => 3]]);
});

test('R12.3 R11.7 a cure clears the city of the Medic at once, also on another player\'s turn', function (array $rest, array $types) {
    $cards = ['athens', 'dublin', 'porto', 'prague', 'riga'];
    $state = MatchFixture::position(
        [[Role::Researcher, 'goteborg', $cards], [Role::Medic, 'porto', []]],
        pieces: ['porto' => ['glass' => 2, 'moss' => 1], ...$rest],
    );

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, $cards));

    expect(array_column($transition->events, 'type'))->toBe($types)
        ->and($transition->events[1])->toEqual(new GameEvent('medic_cleared', ['seat' => 1, 'cityId' => 'porto', 'fever' => 'glass', 'pieces' => 2]))
        ->and($transition->state->pieces)->toBe(['porto' => ['moss' => 1], ...$rest]);
})->with([
    'with a piece in another city' => [['riga' => ['glass' => 1]], ['cure_found', 'medic_cleared']],
    'with the last pieces, which eradicates it' => [[], ['cure_found', 'medic_cleared', 'fever_eradicated']],
]);

test('R1.2 R12.3 the fourth cure wins before the Medic clears anything', function () {
    $cards = ['athens', 'dublin', 'porto', 'prague', 'riga'];
    $state = MatchFixture::position(
        [[Role::Medic, 'goteborg', $cards], [Role::Scientist, 'perth', []]],
        pieces: ['goteborg' => ['glass' => 2]],
        cured: [Fever::Ember, Fever::Moss, Fever::Static],
    );

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, $cards));

    expect(array_column($transition->events, 'type'))->toBe(['cure_found', 'match_won'])
        ->and($transition->state->pieces)->toBe(['goteborg' => ['glass' => 2]]);
});

test('R11.8 no piece of a cured fever is placed in the city of the Medic, and one that is not cured is placed', function (array $cured, int $placed) {
    $state = MatchFixture::position(
        [[Role::Scientist, 'perth', []], [Role::Medic, 'porto', []]],
        pieces: ['riga' => ['glass' => 1]],
        cured: $cured,
    );

    $transition = ($this->infect)($state, 'porto', 'accra');

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'porto', 'fever' => 'glass', 'pieces' => $placed, 'epidemic' => false, 'isProtected' => $placed === 0]),
    ])->and($transition->state->pieces['porto'] ?? [])->toBe($placed === 0 ? [] : ['glass' => $placed]);
})->with([
    'cured' => [[Fever::Glass], 0],
    'another fever is cured' => [[Fever::Moss], 1],
]);

test('R11.8 the city of an eradicated fever is not protected by the Medic, since nothing would be placed', function () {
    $state = MatchFixture::position([[Role::Medic, 'porto', []], [Role::Scientist, 'perth', []]], cured: [Fever::Glass]);

    expect(($this->infect)($state, 'porto', 'accra')->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'porto', 'fever' => 'glass', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
    ]);
});

test('R11.9 the Operations Expert builds a station without a card, and keeps the card of the city', function (array $cards) {
    $state = MatchFixture::position([[Role::OperationsExpert, 'porto', $cards], [Role::Scientist, 'perth', []]]);

    $transition = $this->engine->apply($state, 0, new BuildStation(null));

    expect(MatchFixture::legal($state, BuildStation::class))->toEqual([new BuildStation(null)])
        ->and($transition->events)->toEqual([
            new GameEvent('station_built', ['seat' => 0, 'cityId' => 'porto', 'movedFrom' => null, 'card' => null]),
        ]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 3, stations: ['goteborg', 'porto']));
    MatchFixture::refuses($transition->state, 0, new BuildStation(null));
})->with(['without cards' => [[]], 'with the card of the city' => [['porto', 'riga']]]);

test('R11.9 another role does not build without the card', function () {
    $state = MatchFixture::position([[Role::Scientist, 'porto', ['riga']], [Role::OperationsExpert, 'porto', []]]);

    MatchFixture::refuses($state, 0, new BuildStation(null));
});

test('R12.2 R11.9 with all 6 stations on the board, the Operations Expert moves one', function () {
    $stations = ['goteborg', 'perth', 'accra', 'hanoi', 'denver', 'cebu'];
    $state = MatchFixture::position([[Role::OperationsExpert, 'porto', []], [Role::Scientist, 'perth', []]], stations: $stations);

    $transition = $this->engine->apply($state, 0, new BuildStation('accra'));

    expect($transition->events)->toEqual([
        new GameEvent('station_built', ['seat' => 0, 'cityId' => 'porto', 'movedFrom' => 'accra', 'card' => null]),
    ])->and($transition->state->stations)->toBe(['goteborg', 'perth', 'hanoi', 'denver', 'cebu', 'porto']);
    MatchFixture::refuses($state, 0, new BuildStation(null), new BuildStation('riga'));
});

test('R11.10 once in a turn the Operations Expert flies from a station to any city for any city card, and again in the next turn', function () {
    $state = MatchFixture::position(
        [[Role::OperationsExpert, 'goteborg', ['airlift', 'riga', 'cebu']], [Role::Scientist, 'perth', []]],
        stations: ['goteborg', 'hanoi'],
    );

    $transition = $this->engine->apply($state, 0, new Move(MoveKind::StationFlight, 'hanoi', card: 'riga'));

    $flights = fn (GameState $state): array => array_filter(MatchFixture::legal($state, Move::class), fn (Move $move) => $move->kind === MoveKind::StationFlight);

    // Two city cards, each to every city but Göteborg.
    expect($flights($state))->toHaveCount(2 * 47)
        ->and($transition->events)->toEqual([
            new GameEvent('pawn_moved', ['seat' => 0, 'from' => 'goteborg', 'to' => 'hanoi', 'kind' => 'station-flight', 'link' => null, 'card' => 'riga']),
        ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, playerDiscard: ['riga'], isStationFlightUsed: true)
        ->withSeat(0, cityId: 'hanoi', cards: ['airlift', 'cebu']));
    MatchFixture::refuses($transition->state, 0, new Move(MoveKind::StationFlight, 'accra', card: 'cebu'));

    $nextTurn = $this->engine->apply(
        $transition->state->with(phase: Phase::InfectionCard, infectionCardsLeft: 1, activeSeat: 1),
        1,
        new GoOn,
    )->state;

    expect($nextTurn->activeSeat)->toBe(0)
        ->and($nextTurn->isStationFlightUsed)->toBeFalse()
        ->and($flights($nextTurn))->toHaveCount(47);
});

test('R11.10 a flight that the rules do not allow is refused', function (Role $role, string $from, Move $move) {
    $state = MatchFixture::position([[$role, $from, ['airlift', 'riga']], [Role::Medic, 'perth', ['cebu']]]);

    MatchFixture::refuses($state, 0, $move);
})->with([
    'with an event' => [Role::OperationsExpert, 'goteborg', new Move(MoveKind::StationFlight, 'hanoi', card: 'airlift')],
    'without a card' => [Role::OperationsExpert, 'goteborg', new Move(MoveKind::StationFlight, 'hanoi')],
    'with the card of another player' => [Role::OperationsExpert, 'goteborg', new Move(MoveKind::StationFlight, 'hanoi', card: 'cebu')],
    'from a city without a station' => [Role::OperationsExpert, 'porto', new Move(MoveKind::StationFlight, 'hanoi', card: 'riga')],
    'to the own city' => [Role::OperationsExpert, 'goteborg', new Move(MoveKind::StationFlight, 'goteborg', card: 'riga')],
    'by another role' => [Role::Scientist, 'goteborg', new Move(MoveKind::StationFlight, 'hanoi', card: 'riga')],
]);

test('R11.11 no piece is placed and no outbreak happens where the Quarantine Specialist stands or in a linked city', function (string $cityId, int $before, int $placed, bool $isProtected) {
    $state = MatchFixture::position(
        [[Role::QuarantineSpecialist, 'goteborg', []], [Role::Scientist, 'perth', []]],
        pieces: array_filter([$cityId => array_filter(['glass' => $before])]),
    );

    $transition = ($this->infect)($state, $cityId, 'accra');

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => $cityId, 'fever' => 'glass', 'pieces' => $placed, 'epidemic' => false, 'isProtected' => $isProtected]),
    ])->and($transition->state->pieces[$cityId]['glass'] ?? 0)->toBe($before + $placed)
        ->and($transition->state->infectionDiscard)->toBe([$cityId])
        ->and($transition->state->outbreaks)->toBe(0);
})->with([
    'the city' => ['goteborg', 0, 0, true],
    'a linked city' => ['rotterdam', 1, 0, true],
    'a full linked city' => ['helsinki', 3, 0, true],
    'two links away' => ['dublin', 1, 1, false],
]);

test('R11.11 a chain of outbreaks passes by the protected cities and goes on', function () {
    // The Quarantine Specialist in Houston protects Denver, Halifax and Panama City, which are linked to Vancouver.
    $state = MatchFixture::position(
        [[Role::QuarantineSpecialist, 'houston', []], [Role::Scientist, 'perth', []]],
        pieces: ['vancouver' => ['ember' => 3], 'anchorage' => ['ember' => 3], 'denver' => ['ember' => 3], 'halifax' => ['ember' => 1]],
    );

    $transition = ($this->infect)($state, 'vancouver', 'accra');

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'vancouver', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
        new GameEvent('outbreak', [
            'cityId' => 'vancouver', 'fever' => 'ember', 'number' => 1,
            'infected' => ['auckland'], 'waiting' => ['anchorage'], 'protected' => ['denver', 'halifax', 'panama-city'],
        ]),
        new GameEvent('outbreak', ['cityId' => 'anchorage', 'fever' => 'ember', 'number' => 2, 'infected' => ['sapporo'], 'waiting' => [], 'protected' => []]),
    ]);
    expect($transition->state->pieces)->toEqual([
        'vancouver' => ['ember' => 3], 'anchorage' => ['ember' => 3], 'denver' => ['ember' => 3], 'halifax' => ['ember' => 1],
        'auckland' => ['ember' => 1], 'sapporo' => ['ember' => 1],
    ]);
});

test('R1.4 R11.11 an outbreak beside protected cities does not lose the match when no piece is left', function () {
    // Both cities that are linked to Riga are also linked to Tashkent.
    $state = MatchFixture::position(
        [[Role::QuarantineSpecialist, 'tashkent', []], [Role::Scientist, 'perth', []]],
        pieces: array_fill_keys(['riga', 'perth', 'cebu', 'accra', 'luanda', 'denver', 'houston', 'havana'], ['glass' => 3]),
    );

    $transition = ($this->infect)($state, 'riga', 'accra');

    expect($transition->state->piecesLeft(Fever::Glass))->toBe(0)
        ->and($transition->events[1])->toEqual(new GameEvent('outbreak', [
            'cityId' => 'riga', 'fever' => 'glass', 'number' => 1, 'infected' => [], 'waiting' => [], 'protected' => ['helsinki', 'krakow'],
        ]))
        ->and($transition->state->loss)->toBeNull();
});

test('R12.4 R11.11 an epidemic in a protected city places nothing and causes no outbreak, and its other steps are carried out', function (Role $role, array $cured, array $pieces) {
    $state = MatchFixture::position([[$role, 'rotterdam', []], [Role::Scientist, 'perth', []]], pieces: $pieces, cured: $cured);

    $infected = ($this->epidemic)($state, 'accra', 'rotterdam');

    expect(array_slice($infected->events, 1))->toEqual([
        new GameEvent('rate_increased', ['step' => 2, 'rate' => 2]),
        new GameEvent('city_infected', ['cityId' => 'rotterdam', 'fever' => 'glass', 'pieces' => 0, 'epidemic' => true, 'isProtected' => true]),
    ])->and($infected->state->pieces)->toBe($pieces)
        ->and($infected->state->outbreaks)->toBe(0)
        ->and($infected->state->infectionDiscard)->toBe(['rotterdam']);

    $intensified = $this->engine->apply($infected->state, 0, new GoOn)->state;

    expect($intensified->infectionDeck)->toBe(['rotterdam', 'accra'])
        ->and($intensified->infectionDiscard)->toBe([]);
})->with([
    'R11.11 by the Quarantine Specialist' => [Role::QuarantineSpecialist, [], ['rotterdam' => ['glass' => 2]]],
    'R11.8 by the Medic' => [Role::Medic, [Fever::Glass], ['riga' => ['glass' => 1]]],
]);

test('R11.12 the setup places pieces also where the Quarantine Specialist stands or in a linked city', function () {
    $isInfectedAtHome = fn (GameState $state): bool => in_array(Role::QuarantineSpecialist, array_column($state->seats, 'role'), true)
        && array_intersect_key($state->pieces, array_flip(['goteborg', 'helsinki', 'reykjavik', 'rotterdam'])) !== [];
    $starts = array_map(fn (int $number) => $this->engine->start(4, Difficulty::Standard, "setup {$number}")->state, range(1, 20));

    $state = array_find($starts, $isInfectedAtHome);

    expect($state)->not->toBeNull()
        ->and(array_map(fn (string $cityId) => array_sum($state->pieces[$cityId]), $state->infectionDiscard))->toBe([3, 3, 3, 2, 2, 2, 1, 1, 1]);
});

test('R11.13 the Researcher gives any city card to a player in the same city, on the turn of either', function (int $activeSeat, int $askedSeat) {
    $state = MatchFixture::position(
        [[Role::Researcher, 'porto', ['riga', 'airlift', 'cebu']], [Role::Scientist, 'porto', ['tunis']], [Role::Medic, 'perth', []]],
        activeSeat: $activeSeat,
    );
    $share = new ShareKnowledge('cebu', 0, 1);

    $asked = $this->engine->apply($state, $activeSeat, $share);

    expect(MatchFixture::legal($state, ShareKnowledge::class, $activeSeat))->toEqual([new ShareKnowledge('riga', 0, 1), $share])
        ->and($asked->events)->toEqual([
            new GameEvent('share_asked', ['seat' => $activeSeat, 'askedSeat' => $askedSeat, 'card' => 'cebu', 'giver' => 0, 'receiver' => 1]),
        ])
        ->and($asked->state->question)->toEqual(new Question($activeSeat, $askedSeat, $share));

    $agreed = $this->engine->apply($asked->state, $askedSeat, new Answer(true))->state;

    expect(array_column($agreed->seats, 'cards'))->toBe([['riga', 'airlift'], ['tunis', 'cebu'], []])
        ->and($agreed->actionsLeft)->toBe(3);
})->with(['the Researcher\'s turn' => [0, 1], 'the other player\'s turn' => [1, 0]]);

test('R11.13 R5.7 a share with the Researcher that the rules do not allow is refused', function (int $activeSeat, ShareKnowledge $share) {
    $state = MatchFixture::position([
        [Role::Researcher, 'porto', ['riga', 'airlift']],
        [Role::Scientist, 'porto', ['cebu', 'forecast']],
        [Role::Medic, 'perth', []],
    ], activeSeat: $activeSeat);

    MatchFixture::refuses($state, $activeSeat, $share);
})->with([
    'an event from the Researcher' => [0, new ShareKnowledge('airlift', 0, 1)],
    'the card of another city to the Researcher' => [0, new ShareKnowledge('cebu', 1, 0)],
    'the card of another city to the Researcher, on the other turn' => [1, new ShareKnowledge('cebu', 1, 0)],
    'a card to a player in another city' => [0, new ShareKnowledge('riga', 0, 2)],
]);

test('R11.13 R5.7 giving and taking are both offered when both are possible, and each asks the other player', function (int $activeSeat, int $askedSeat) {
    $state = MatchFixture::position(
        [[Role::Researcher, 'porto', ['riga']], [Role::Scientist, 'porto', ['porto']]],
        activeSeat: $activeSeat,
    );
    $shares = [new ShareKnowledge('riga', 0, 1), new ShareKnowledge('porto', 1, 0)];

    expect(MatchFixture::legal($state, ShareKnowledge::class, $activeSeat))->toEqualCanonicalizing($shares);

    foreach ($shares as $share) {
        expect($this->engine->apply($state, $activeSeat, $share)->state->question)->toEqual(new Question($activeSeat, $askedSeat, $share));
    }
})->with(['the Researcher\'s turn' => [0, 1], 'the other player\'s turn' => [1, 0]]);

test('R11.14 the Scientist finds a cure with four cards, and chooses which when there are five', function (array $cards, int $choices) {
    $state = MatchFixture::position([[Role::Scientist, 'goteborg', $cards], [Role::Medic, 'perth', []]], pieces: ['riga' => ['glass' => 1]]);
    $payment = ['athens', 'dublin', 'porto', 'prague'];

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, $payment));

    expect(MatchFixture::legal($state, FindCure::class))->toHaveCount($choices)
        ->and($transition->events)->toEqual([new GameEvent('cure_found', ['seat' => 0, 'fever' => 'glass', 'cards' => $payment])])
        ->and($transition->state->cured)->toBe([Fever::Glass])
        ->and($transition->state->seats[0]->cards)->toBe(array_values(array_diff($cards, $payment)));
    MatchFixture::refuses($state, 0, new FindCure(Fever::Glass, ['athens', 'dublin', 'porto']), new FindCure(Fever::Glass, ['athens', 'dublin', 'porto', 'prague', 'riga']));
})->with([
    'four' => [['athens', 'dublin', 'porto', 'prague'], 1],
    'five' => [['athens', 'dublin', 'porto', 'prague', 'riga'], 5],
]);

test('R11.14 R5.8 another role still needs five cards', function () {
    $cards = ['athens', 'dublin', 'porto', 'prague'];
    $state = MatchFixture::position([[Role::Researcher, 'goteborg', $cards], [Role::Scientist, 'goteborg', []]]);

    MatchFixture::refuses($state, 0, new FindCure(Fever::Glass, $cards));
});

test('R11.4 R11.7 Dispatcher and Medic: the Dispatcher moves the Medic, who clears the city there without an action of their own', function () {
    $state = MatchFixture::position(
        [[Role::Dispatcher, 'porto', []], [Role::Medic, 'hanoi', []]],
        pieces: ['porto' => ['glass' => 3], 'riga' => ['glass' => 1]],
        cured: [Fever::Glass],
    );

    $transition = ($this->agreed)($state, 0, new Move(MoveKind::ToPawn, 'porto', pawn: 1), 1);

    expect(array_column($transition->events, 'type'))->toBe(['pawn_moved_by_other', 'medic_cleared'])
        ->and($transition->state->pieces)->toBe(['riga' => ['glass' => 1]])
        ->and($transition->state->actionsLeft)->toBe(3);
});

test('R11.4 R11.11 Dispatcher and Quarantine Specialist: the protection goes along with the pawn', function () {
    $state = MatchFixture::position([[Role::Dispatcher, 'tunis', []], [Role::QuarantineSpecialist, 'goteborg', []]]);

    $moved = ($this->agreed)($state, 0, new Move(MoveKind::ToPawn, 'tunis', pawn: 1), 1)->state;

    // Rotterdam is linked to Göteborg, and Casablanca to Tunis.
    expect(($this->infect)($state, 'rotterdam', 'accra')->state->pieces)->toBe([])
        ->and(($this->infect)($state, 'casablanca', 'accra')->state->pieces)->toBe(['casablanca' => ['moss' => 1]])
        ->and(($this->infect)($moved, 'rotterdam', 'accra')->state->pieces)->toBe(['rotterdam' => ['glass' => 1]])
        ->and(($this->infect)($moved, 'casablanca', 'accra')->state->pieces)->toBe([]);
});

test('R11.4 R11.10 Dispatcher and Operations Expert: the Dispatcher does not get the flight for any city card, and does not use it up', function () {
    $state = MatchFixture::position(
        [[Role::Dispatcher, 'goteborg', ['riga']], [Role::OperationsExpert, 'goteborg', ['cebu']]],
        stations: ['goteborg', 'perth'],
    );

    MatchFixture::refuses($state, 0, new Move(MoveKind::StationFlight, 'hanoi', card: 'riga'), new Move(MoveKind::StationFlight, 'hanoi', pawn: 1, card: 'riga'));

    $moved = ($this->agreed)($state, 0, new Move(MoveKind::ShuttleFlight, 'perth', pawn: 1), 1)->state;

    expect($moved->isStationFlightUsed)->toBeFalse()
        ->and($this->engine->legalActions($moved->with(activeSeat: 1), 1))->toContainEqual(new Move(MoveKind::StationFlight, 'hanoi', card: 'cebu'));
});

test('R11.8 R11.11 Medic and Quarantine Specialist: each protects their own cities in one chain, the Medic only against a cured fever', function (array $cured, array $infected, array $protected) {
    // Vancouver breaks out. The Medic stands in Auckland, and the Quarantine Specialist in Houston.
    $state = MatchFixture::position(
        [[Role::Medic, 'auckland', []], [Role::QuarantineSpecialist, 'houston', []]],
        pieces: ['vancouver' => ['ember' => 3]],
        cured: $cured,
    );

    expect(($this->infect)($state, 'vancouver', 'accra')->events[1])->toEqual(new GameEvent('outbreak', [
        'cityId' => 'vancouver', 'fever' => 'ember', 'number' => 1, 'infected' => $infected, 'waiting' => [], 'protected' => $protected,
    ]));
})->with([
    'cured' => [[Fever::Ember], ['anchorage'], ['auckland', 'denver', 'halifax', 'panama-city']],
    'not cured' => [[Fever::Glass], ['anchorage', 'auckland'], ['denver', 'halifax', 'panama-city']],
]);

test('R12.3 R11.14 Medic and Scientist: a cure with four cards clears the city of the Medic and can eradicate the fever', function () {
    $cards = ['athens', 'dublin', 'porto', 'prague'];
    $state = MatchFixture::position(
        [[Role::Scientist, 'goteborg', $cards], [Role::Medic, 'riga', []]],
        pieces: ['riga' => ['glass' => 2]],
    );

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, $cards));

    expect(array_column($transition->events, 'type'))->toBe(['cure_found', 'medic_cleared', 'fever_eradicated'])
        ->and($transition->state->pieces)->toBe([])
        ->and($transition->state->isEradicated(Fever::Glass))->toBeTrue();
});

test('R11.13 R11.14 Researcher and Scientist: a card that is given makes the fourth, and the cure is legal', function () {
    $state = MatchFixture::position([[Role::Scientist, 'goteborg', ['athens', 'dublin', 'porto']], [Role::Researcher, 'goteborg', ['riga']]]);
    $cure = new FindCure(Fever::Glass, ['athens', 'dublin', 'porto', 'riga']);

    MatchFixture::refuses($state, 0, $cure);

    $shared = ($this->agreed)($state, 0, new ShareKnowledge('riga', 1, 0), 1)->state;

    expect($this->engine->apply($shared, 0, $cure)->state->cured)->toBe([Fever::Glass]);
});

test('R12.2 R11.2 R11.9 Contingency Planner and Operations Expert: a stored Government Grant and a free station each move one of six', function () {
    $state = MatchFixture::position(
        [[Role::OperationsExpert, 'porto', []], [Role::ContingencyPlanner, 'perth', []]],
        stations: ['goteborg', 'perth', 'accra', 'hanoi', 'denver', 'cebu'],
    )->withSeat(1, storedEvent: Event::GovernmentGrant);

    $granted = $this->engine->apply($state, 1, new PlayEvent(Event::GovernmentGrant, cityId: 'riga', movedFrom: 'accra'))->state;
    $built = $this->engine->apply($granted, 0, new BuildStation('perth'))->state;

    expect($granted->stations)->toBe(['goteborg', 'perth', 'hanoi', 'denver', 'cebu', 'riga'])
        ->and($granted->actionsLeft)->toBe(4)
        ->and($built->stations)->toBe(['goteborg', 'hanoi', 'denver', 'cebu', 'riga', 'porto'])
        ->and($built->actionsLeft)->toBe(3)
        ->and($built->playerDiscard)->toBe([]);
});

test('R11.2 R11.5 R10.4 Contingency Planner and Dispatcher: both ask for another\'s pawn, and only the Dispatcher\'s way takes an action', function () {
    $state = MatchFixture::position([
        [Role::Dispatcher, 'porto', []],
        [Role::ContingencyPlanner, 'perth', []],
        [Role::Scientist, 'goteborg', []],
    ])->withSeat(1, storedEvent: Event::Airlift);
    $airlift = new PlayEvent(Event::Airlift, pawn: 2, cityId: 'riga');
    $drive = new Move(MoveKind::DriveOrFerry, 'krakow', pawn: 2);

    expect($this->engine->apply($state, 1, $airlift)->state->question)->toEqual(new Question(1, 2, $airlift));

    $lifted = ($this->agreed)($state, 1, $airlift, 2)->state;

    expect($lifted->seats[2]->cityId)->toBe('riga')
        ->and($lifted->actionsLeft)->toBe(4)
        ->and($this->engine->apply($lifted, 0, $drive)->state->question)->toEqual(new Question(0, 2, $drive));

    $driven = ($this->agreed)($lifted, 0, $drive, 2)->state;

    expect($driven->seats[2]->cityId)->toBe('krakow')
        ->and($driven->actionsLeft)->toBe(3);
});

test('R11.1 R11.13 Contingency Planner and Researcher: a stored event can never be given away', function (int $activeSeat) {
    $state = MatchFixture::position(
        [[Role::ContingencyPlanner, 'porto', ['porto']], [Role::Researcher, 'porto', ['riga']]],
        activeSeat: $activeSeat,
    )->withSeat(0, storedEvent: Event::Airlift);

    expect(MatchFixture::legal($state, ShareKnowledge::class, $activeSeat))
        ->toEqualCanonicalizing([new ShareKnowledge('porto', 0, 1), new ShareKnowledge('riga', 1, 0)]);
    MatchFixture::refuses($state, $activeSeat, new ShareKnowledge('airlift', 0, 1));
})->with(['the Contingency Planner\'s turn' => 0, 'the Researcher\'s turn' => 1]);
