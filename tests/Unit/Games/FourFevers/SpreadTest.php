<?php

use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->map = CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json');
    $this->engine = new Engine($this->map);

    // Seat 0 is about to turn the first of two infection cards. The roles change nothing in these tests.
    $this->position = fn (array $infectionDeck, array $pieces = [], mixed ...$changes): GameState => MatchFixture::withRoles($this->engine->start(3, Difficulty::Standard, 'alpha')->state, Role::ContingencyPlanner, Role::Scientist, Role::Researcher)
        ->with(...[
            'activeSeat' => 0,
            'actionsLeft' => 0,
            'fevers' => [
                'americas' => Fever::Ember,
                'europe' => Fever::Glass,
                'africa-and-the-gulf' => Fever::Moss,
                'asia-and-the-pacific' => Fever::Static,
            ],
            'infectionDeck' => $infectionDeck,
            'infectionDiscard' => [],
            'pieces' => $pieces,
            'phase' => Phase::InfectionCard,
            'infectionCardsLeft' => 2,
            ...$changes,
        ]);

    // The same, but seat 0 is about to draw an Epidemic card.
    $this->epidemic = fn (array $infectionDeck, array $pieces = [], mixed ...$changes): GameState => ($this->position)($infectionDeck, $pieces, ...[
        'phase' => Phase::Draw,
        'infectionCardsLeft' => 0,
        'playerDeck' => ['riga', 'epidemic', 'porto'],
        ...$changes,
    ]);

    $this->goOn = fn (GameState $state): Transition => $this->engine->apply($state, 0, new GoOn);

    $this->outbreakCities = fn (Transition $transition): array => array_column(array_column(
        array_filter($transition->events, fn (GameEvent $event) => $event->type === 'outbreak'),
        'data',
    ), 'cityId');
});

test('R8.1 R8.2 as many infection cards as the rate says are turned one at a time, and each city gets a piece of the fever of its region', function (int $step, int $rate) {
    $deck = ['denver', 'porto', 'accra', 'perth', 'havana'];
    $fevers = ['denver' => 'ember', 'porto' => 'glass', 'accra' => 'moss', 'perth' => 'static'];
    $pieces = [];

    $transition = ($this->goOn)(($this->position)($deck, phase: Phase::Spread, infectionCardsLeft: 0, infectionStep: $step));

    expect($transition->events)->toEqual([new GameEvent('spread_started', ['cards' => $rate])])
        ->and($transition->state->infectionDeck)->toBe($deck);

    for ($turned = 1; $turned <= $rate; $turned++) {
        $cityId = $deck[$turned - 1];
        $pieces[$cityId] = [$fevers[$cityId] => 1];

        expect($transition->state->phase)->toBe(Phase::InfectionCard)
            ->and($transition->state->activeSeat)->toBe(0);

        $transition = ($this->goOn)($transition->state);

        expect($transition->events[0])->toEqual(new GameEvent('city_infected', ['cityId' => $cityId, 'fever' => $fevers[$cityId], 'pieces' => 1, 'epidemic' => false, 'isProtected' => false]))
            ->and($transition->state->infectionDiscard)->toBe(array_slice($deck, 0, $turned))
            ->and($transition->state->infectionDeck)->toBe(array_slice($deck, $turned))
            ->and($transition->state->pieces)->toBe($pieces);
    }

    expect($transition->state->phase)->toBe(Phase::Actions)
        ->and($transition->state->activeSeat)->toBe(1);
})->with([
    'step 1' => [1, 2],
    'step 2' => [2, 2],
    'step 3' => [3, 2],
    'step 4' => [4, 3],
    'step 5' => [5, 3],
    'step 6' => [6, 4],
    'step 7' => [7, 4],
]);

test('R8.3 a city takes up to 3 pieces of each fever without an outbreak', function (array $before, array $after) {
    $transition = ($this->goOn)(($this->position)(['denver', 'porto'], ['denver' => $before]));

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'denver', 'fever' => 'ember', 'pieces' => 1, 'epidemic' => false, 'isProtected' => false]),
    ]);
    expect($transition->state->pieces)->toEqual(['denver' => $after])
        ->and($transition->state->outbreaks)->toBe(0);
})->with([
    'the third piece' => [['ember' => 2], ['ember' => 3]],
    'with 3 of another fever' => [['glass' => 3], ['glass' => 3, 'ember' => 1]],
]);

test('R8.3 R9.1 a fourth piece is an outbreak, which gives each linked city 1 piece of that fever, also in another region', function () {
    $transition = ($this->goOn)(($this->position)(['salvador', 'porto'], [
        'salvador' => ['ember' => 3],
        'dakar' => ['moss' => 3],
        'manaus' => ['ember' => 1],
    ], outbreaks: 2));

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'salvador', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
        new GameEvent('outbreak', [
            'cityId' => 'salvador', 'fever' => 'ember', 'number' => 3,
            'infected' => ['accra', 'dakar', 'manaus', 'montevideo'], 'waiting' => [], 'protected' => [],
        ]),
    ]);
    expect($transition->state->outbreaks)->toBe(3)
        ->and($transition->state->pieces)->toEqual([
            'salvador' => ['ember' => 3],
            'accra' => ['ember' => 1],
            'dakar' => ['moss' => 3, 'ember' => 1],
            'manaus' => ['ember' => 2],
            'montevideo' => ['ember' => 1],
        ]);
});

test('R9.2 R9.3 R12.1 a chain that comes back, with two outbreaks waiting at once, gives each city one outbreak and no piece', function () {
    $transition = ($this->goOn)(($this->position)(['halifax', 'porto'], [
        'halifax' => ['ember' => 3],
        'havana' => ['ember' => 3],
        'houston' => ['ember' => 3],
    ]));

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'halifax', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
        new GameEvent('outbreak', [
            'cityId' => 'halifax', 'fever' => 'ember', 'number' => 1,
            'infected' => ['denver', 'dublin', 'reykjavik', 'vancouver'], 'waiting' => ['havana', 'houston'], 'protected' => [],
        ]),
        new GameEvent('outbreak', ['cityId' => 'havana', 'fever' => 'ember', 'number' => 2, 'infected' => ['panama-city'], 'waiting' => [], 'protected' => []]),
        new GameEvent('outbreak', ['cityId' => 'houston', 'fever' => 'ember', 'number' => 3, 'infected' => ['denver', 'panama-city'], 'waiting' => [], 'protected' => []]),
    ]);
    expect($transition->state->pieces)->toEqual([
        'halifax' => ['ember' => 3],
        'havana' => ['ember' => 3],
        'houston' => ['ember' => 3],
        'denver' => ['ember' => 2],
        'dublin' => ['ember' => 1],
        'reykjavik' => ['ember' => 1],
        'vancouver' => ['ember' => 1],
        'panama-city' => ['ember' => 2],
    ])->and($transition->state->outbreaks)->toBe(3)
        ->and($transition->state->loss)->toBeNull();
});

test('R9.2 a city that gets its third piece in a chain breaks out when the chain hits it again', function () {
    $transition = ($this->goOn)(($this->position)(['halifax', 'porto'], [
        'halifax' => ['ember' => 3],
        'havana' => ['ember' => 3],
        'houston' => ['ember' => 3],
        'panama-city' => ['ember' => 2],
    ]));

    expect(array_slice($transition->events, 2))->toEqual([
        new GameEvent('outbreak', ['cityId' => 'havana', 'fever' => 'ember', 'number' => 2, 'infected' => ['panama-city'], 'waiting' => [], 'protected' => []]),
        new GameEvent('outbreak', ['cityId' => 'houston', 'fever' => 'ember', 'number' => 3, 'infected' => ['denver'], 'waiting' => ['panama-city'], 'protected' => []]),
        new GameEvent('outbreak', ['cityId' => 'panama-city', 'fever' => 'ember', 'number' => 4, 'infected' => ['guayaquil', 'manaus', 'vancouver'], 'waiting' => [], 'protected' => []]),
    ]);
    expect($transition->state->pieces['panama-city'])->toBe(['ember' => 3])
        ->and($transition->state->pieces['vancouver'])->toBe(['ember' => 2]);
});

test('R12.1 outbreaks come in the order they were caused, so a city that is hit later waits behind the others', function () {
    $transition = ($this->goOn)(($this->position)(['halifax', 'porto'], [
        'halifax' => ['ember' => 3],
        'havana' => ['ember' => 3],
        'houston' => ['ember' => 3],
        'panama-city' => ['ember' => 3],
    ]));

    expect(($this->outbreakCities)($transition))->toBe(['halifax', 'havana', 'houston', 'panama-city'])
        ->and($transition->events[2]->data['waiting'])->toBe(['panama-city'])
        ->and($transition->events[3]->data['waiting'])->toBe([]);
});

test('R9.3 a city that broke out on one card can break out again on the next', function () {
    $first = ($this->goOn)(($this->position)(['anchorage', 'vancouver'], [
        'anchorage' => ['ember' => 3],
        'vancouver' => ['ember' => 3],
    ]));

    $second = ($this->goOn)($first->state);

    expect(($this->outbreakCities)($first))->toBe(['anchorage', 'vancouver'])
        ->and(($this->outbreakCities)($second))->toBe(['vancouver', 'anchorage'])
        ->and($second->state->outbreaks)->toBe(4);
});

test('R12.1 the alphabetical order of the city IDs is that of the English names, with Göteborg before Guayaquil', function () {
    $cityIds = array_keys($this->map->cities);
    sort($cityIds);

    $names = array_map(fn (string $cityId) => $this->map->city($cityId)->name, $cityIds);

    expect($names)->toBe([
        'Accra', 'Addis Ababa', 'Alexandria', 'Anchorage', 'Antananarivo', 'Athens', 'Auckland', 'Brisbane', 'Bucharest', 'Busan',
        'Cape Town', 'Casablanca', 'Cebu', 'Chittagong', 'Colombo', 'Dakar', 'Dar es Salaam', 'Denver', 'Dublin', 'Göteborg',
        'Guayaquil', 'Halifax', 'Hanoi', 'Havana', 'Helsinki', 'Houston', 'Kathmandu', 'Kraków', 'La Paz', 'Luanda',
        'Manaus', 'Marseille', 'Montevideo', 'Muscat', 'Nairobi', 'Panama City', 'Perth', 'Porto', 'Prague', 'Reykjavik',
        'Riga', 'Rotterdam', 'Salvador', 'Sapporo', 'Singapore', 'Tashkent', 'Tunis', 'Vancouver',
    ]);
});

test('R7.2 an epidemic fills the city of the bottom card up to 3, with an outbreak if it had any piece of the fever', function (array $before, int $placed, array $outbreaks) {
    $transition = ($this->goOn)(($this->epidemic)(['porto', 'accra', 'anchorage'], $before));

    expect($transition->events[2])->toEqual(new GameEvent('city_infected', ['cityId' => 'anchorage', 'fever' => 'ember', 'pieces' => $placed, 'epidemic' => true, 'isProtected' => false]))
        ->and(($this->outbreakCities)($transition))->toBe($outbreaks)
        ->and($transition->state->outbreaks)->toBe(count($outbreaks))
        ->and($transition->state->pieces['anchorage']['ember'])->toBe(3)
        ->and($transition->state->infectionDeck)->toBe(['porto', 'accra'])
        ->and($transition->state->infectionDiscard)->toBe(['anchorage']);
})->with([
    'an empty city' => [[], 3, []],
    'a city with only another fever' => [['anchorage' => ['static' => 3]], 3, []],
    'a city with 1 piece' => [['anchorage' => ['ember' => 1]], 2, ['anchorage']],
    'a full city' => [['anchorage' => ['ember' => 3]], 0, ['anchorage']],
]);

test('R1.3 the match goes on after the 7th outbreak', function () {
    $transition = ($this->goOn)(($this->position)(['anchorage', 'porto'], ['anchorage' => ['ember' => 3]], outbreaks: 6));

    expect($transition->state->outbreaks)->toBe(7)
        ->and($transition->state->loss)->toBeNull();
});

test('R1.3 the 8th outbreak loses the match at once in the middle of a chain, and spreads nothing', function () {
    $transition = ($this->goOn)(($this->position)(['halifax', 'porto'], [
        'halifax' => ['ember' => 3],
        'havana' => ['ember' => 3],
        'houston' => ['ember' => 3],
    ], outbreaks: 6));

    expect(array_slice($transition->events, 1))->toEqual([
        new GameEvent('outbreak', [
            'cityId' => 'halifax', 'fever' => 'ember', 'number' => 7,
            'infected' => ['denver', 'dublin', 'reykjavik', 'vancouver'], 'waiting' => ['havana', 'houston'], 'protected' => [],
        ]),
        new GameEvent('outbreak', ['cityId' => 'havana', 'fever' => 'ember', 'number' => 8, 'infected' => [], 'waiting' => [], 'protected' => []]),
        new GameEvent('match_lost', ['reason' => 'outbreaks', 'cityId' => 'havana']),
    ]);
    expect($transition->state->loss)->toBe(Loss::Outbreaks)
        ->and($transition->state->outbreaks)->toBe(8)
        ->and($transition->state->pieces)->not->toHaveKey('panama-city')
        ->and($transition->state->phase)->toBe(Phase::InfectionCard)
        ->and($transition->state->activeSeat)->toBe(0);
});

test('R1.4 the last piece of a fever may be placed, and the match is lost when the next one is needed', function () {
    $state = ($this->position)(['denver', 'houston'], [
        ...array_fill_keys(['perth', 'cebu', 'hanoi', 'busan', 'kathmandu', 'chittagong', 'colombo'], ['ember' => 3]),
        'singapore' => ['ember' => 2],
    ]);

    $last = ($this->goOn)($state);

    expect($last->state->pieces['denver'])->toBe(['ember' => 1])
        ->and($last->state->piecesLeft(Fever::Ember))->toBe(0)
        ->and($last->state->loss)->toBeNull();

    $missing = ($this->goOn)($last->state);

    expect($missing->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'houston', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
        new GameEvent('match_lost', ['reason' => 'pieces', 'cityId' => 'houston', 'fever' => 'ember', 'missing' => 1]),
    ]);
    expect($missing->state->loss)->toBe(Loss::Pieces)
        ->and($missing->state->pieces)->toEqual($last->state->pieces)
        ->and($missing->state->phase)->toBe(Phase::InfectionCard)
        ->and($missing->state->activeSeat)->toBe(0);
});

test('R1.4 a chain places the last piece and is lost at the next city that needs one', function () {
    $transition = ($this->goOn)(($this->position)(['anchorage', 'porto'], [
        ...array_fill_keys(['anchorage', 'perth', 'cebu', 'hanoi', 'kathmandu', 'chittagong', 'colombo'], ['ember' => 3]),
        'singapore' => ['ember' => 2],
    ]));

    expect(array_slice($transition->events, 1))->toEqual([
        new GameEvent('outbreak', ['cityId' => 'anchorage', 'fever' => 'ember', 'number' => 1, 'infected' => ['sapporo'], 'waiting' => [], 'protected' => []]),
        new GameEvent('match_lost', ['reason' => 'pieces', 'cityId' => 'vancouver', 'fever' => 'ember', 'missing' => 1]),
    ]);
    expect($transition->state->loss)->toBe(Loss::Pieces)
        ->and($transition->state->piecesLeft(Fever::Ember))->toBe(0);
});

test('R1.4 an outbreak whose linked cities need no piece does not lose when none is left', function () {
    // All 24 pieces are out. Anchorage only makes its neighbours wait. The loss comes with Sapporo, which needs a piece for Busan.
    $transition = ($this->goOn)(($this->position)(['anchorage', 'porto'], array_fill_keys(
        ['anchorage', 'sapporo', 'vancouver', 'perth', 'hanoi', 'kathmandu', 'chittagong', 'colombo'],
        ['ember' => 3],
    )));

    expect(array_slice($transition->events, 1))->toEqual([
        new GameEvent('outbreak', ['cityId' => 'anchorage', 'fever' => 'ember', 'number' => 1, 'infected' => [], 'waiting' => ['sapporo', 'vancouver'], 'protected' => []]),
        new GameEvent('outbreak', ['cityId' => 'sapporo', 'fever' => 'ember', 'number' => 2, 'infected' => [], 'waiting' => [], 'protected' => []]),
        new GameEvent('match_lost', ['reason' => 'pieces', 'cityId' => 'busan', 'fever' => 'ember', 'missing' => 1]),
    ]);
});

test('R1.4 R7.2 an epidemic that finds too few pieces places those that are left and loses the match before any outbreak', function (array $denver, int $singapore, int $placed, int $total) {
    $transition = ($this->goOn)(($this->epidemic)(['porto', 'denver'], [
        ...array_fill_keys(['perth', 'cebu', 'hanoi', 'busan', 'kathmandu', 'chittagong', 'colombo'], ['ember' => 3]),
        'singapore' => ['ember' => $singapore],
        ...$denver,
    ]));

    expect(array_slice($transition->events, 2))->toEqual([
        new GameEvent('city_infected', ['cityId' => 'denver', 'fever' => 'ember', 'pieces' => $placed, 'epidemic' => true, 'isProtected' => false]),
        new GameEvent('match_lost', ['reason' => 'pieces', 'cityId' => 'denver', 'fever' => 'ember', 'missing' => 1]),
    ]);
    expect($transition->state->loss)->toBe(Loss::Pieces)
        ->and($transition->state->pieces['denver'])->toBe(['ember' => $total])
        ->and($transition->state->outbreaks)->toBe(0)
        ->and($transition->state->phase)->toBe(Phase::Draw);
})->with([
    '2 of the 3 for an empty city' => [[], 1, 2, 2],
    '1 of the 2 for a city with 1' => [['denver' => ['ember' => 1]], 1, 1, 2],
]);

test('R5.9 a cured fever still gets pieces and breaks out', function () {
    $transition = ($this->goOn)(($this->position)(['anchorage', 'porto'], ['anchorage' => ['ember' => 3]], cured: [Fever::Ember]));

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'anchorage', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
        new GameEvent('outbreak', ['cityId' => 'anchorage', 'fever' => 'ember', 'number' => 1, 'infected' => ['sapporo', 'vancouver'], 'waiting' => [], 'protected' => []]),
    ]);
    expect($transition->state->pieces)->toEqual(['anchorage' => ['ember' => 3], 'sapporo' => ['ember' => 1], 'vancouver' => ['ember' => 1]]);
});

test('R5.9 R7.2 an epidemic of a cured fever that is still on the board places 3 pieces', function () {
    $transition = ($this->goOn)(($this->epidemic)(['porto', 'anchorage'], ['denver' => ['ember' => 1]], cured: [Fever::Ember]));

    expect($transition->state->pieces)->toEqual(['denver' => ['ember' => 1], 'anchorage' => ['ember' => 3]]);
});

test('R1.4 R5.9 a cured fever can lose the match for want of pieces', function () {
    $transition = ($this->goOn)(($this->position)(['denver', 'porto'], array_fill_keys(
        ['perth', 'cebu', 'hanoi', 'busan', 'kathmandu', 'chittagong', 'colombo', 'singapore'],
        ['ember' => 3],
    ), cured: [Fever::Ember]));

    expect(array_last($transition->events))->toEqual(new GameEvent('match_lost', ['reason' => 'pieces', 'cityId' => 'denver', 'fever' => 'ember', 'missing' => 1]))
        ->and($transition->state->loss)->toBe(Loss::Pieces);
});

test('R5.10 R8.2 the card of an eradicated fever places nothing and goes to the discard pile', function () {
    $state = ($this->position)(['denver', 'porto'], ['denver' => ['glass' => 3]], cured: [Fever::Ember]);

    $transition = ($this->goOn)($state);

    expect($transition->events)->toEqual([
        new GameEvent('city_infected', ['cityId' => 'denver', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => false, 'isProtected' => false]),
    ]);
    expect($transition->state)->toEqual($state->with(infectionDeck: ['porto'], infectionDiscard: ['denver'], infectionCardsLeft: 1));
});

test('R5.10 R7.2 an epidemic of an eradicated fever places nothing, and its other steps are carried out', function () {
    $state = ($this->epidemic)(['porto', 'accra', 'denver'], ['denver' => ['glass' => 3]], cured: [Fever::Ember]);

    $infected = ($this->goOn)($state);

    expect(array_slice($infected->events, 1))->toEqual([
        new GameEvent('rate_increased', ['step' => 2, 'rate' => 2]),
        new GameEvent('city_infected', ['cityId' => 'denver', 'fever' => 'ember', 'pieces' => 0, 'epidemic' => true, 'isProtected' => false]),
    ]);
    expect($infected->state->pieces)->toBe(['denver' => ['glass' => 3]])
        ->and($infected->state->infectionDiscard)->toBe(['denver'])
        ->and($infected->state->phase)->toBe(Phase::Intensify);

    $intensified = ($this->goOn)($infected->state);

    expect($intensified->events)->toEqual([new GameEvent('infection_shuffled', ['cards' => 1])])
        ->and($intensified->state->infectionDeck)->toBe(['denver', 'porto', 'accra'])
        ->and($intensified->state->infectionDiscard)->toBe([]);
});

test('R8.1 a turned infection card leaves the top known layer, and none when no card on top is known', function (array $before, array $after) {
    $state = ($this->position)(['denver', 'porto', 'accra', 'perth'], knownLayers: $before);

    expect(($this->goOn)($state)->state->knownLayers)->toBe($after);
})->with([
    'a layer with more cards' => [[2, 1], [1, 1]],
    'the last card of a layer' => [[1, 2], [2]],
    'no known layer' => [[], []],
]);
