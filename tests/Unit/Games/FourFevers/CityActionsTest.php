<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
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
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    // Seat 0 of three has the turn. Seat 1 stands in Perth and seat 2 in Accra, both without cards. The board has no pieces. The roles change nothing in these tests.
    $this->position = fn (string $cityId, array $cards = [], mixed ...$changes): GameState => MatchFixture::withRoles($this->engine->start(3, Difficulty::Standard, 'alpha')->state, Role::QuarantineSpecialist, Role::ContingencyPlanner, Role::Scientist)
        ->with(...[
            'activeSeat' => 0,
            'fevers' => [
                'americas' => Fever::Ember,
                'europe' => Fever::Glass,
                'africa-and-the-gulf' => Fever::Moss,
                'asia-and-the-pacific' => Fever::Static,
            ],
            'pieces' => [],
            ...$changes,
        ])
        ->withSeat(0, cityId: $cityId, cards: $cards)
        ->withSeat(1, cityId: 'perth', cards: [])
        ->withSeat(2, cityId: 'accra', cards: []);

    // Seat 0 is in Porto with seat 1 and could take every kind of action there.
    $this->meeting = fn (array $cards, array $otherCards, mixed ...$changes): GameState => ($this->position)('porto', $cards, ...$changes)
        ->withSeat(1, cityId: 'porto', cards: $otherCards);
});

test('R5.5 a research station is built for the card of the city, and none is moved while one is left', function (array $stations) {
    $state = ($this->position)('porto', ['airlift', 'porto', 'riga'], stations: $stations, playerDiscard: ['cebu']);

    $transition = $this->engine->apply($state, 0, new BuildStation(null));

    expect(MatchFixture::legal($state, BuildStation::class))->toEqual([new BuildStation(null)])
        ->and($transition->events)->toEqual([
            new GameEvent('station_built', ['seat' => 0, 'cityId' => 'porto', 'movedFrom' => null, 'card' => 'porto']),
        ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, stations: [...$stations, 'porto'], playerDiscard: ['cebu', 'porto'])
        ->withSeat(0, cards: ['airlift', 'riga']));
})->with([
    'the second' => [['goteborg']],
    'the sixth' => [['goteborg', 'perth', 'accra', 'hanoi', 'denver']],
]);

test('R5.5 with all 6 stations on the board, the player chooses which one moves', function () {
    $stations = ['goteborg', 'perth', 'accra', 'hanoi', 'denver', 'cebu'];
    $state = ($this->position)('porto', ['porto'], stations: $stations);

    $transition = $this->engine->apply($state, 0, new BuildStation('accra'));

    expect(MatchFixture::legal($state, BuildStation::class))->toEqual(array_map(fn (string $cityId) => new BuildStation($cityId), $stations))
        ->and($transition->events)->toEqual([
            new GameEvent('station_built', ['seat' => 0, 'cityId' => 'porto', 'movedFrom' => 'accra', 'card' => 'porto']),
        ])
        ->and($transition->state->stations)->toBe(['goteborg', 'perth', 'hanoi', 'denver', 'cebu', 'porto'])
        ->and($transition->state->actionsLeft)->toBe(3);

    MatchFixture::refuses($state, 0, new BuildStation(null), new BuildStation('porto'), new BuildStation('riga'));
});

test('R5.5 a station that the rules do not allow is refused', function (array $cards, array $stations, ?string $movedFrom) {
    $state = ($this->position)('porto', $cards, stations: $stations);

    MatchFixture::refuses($state, 0, new BuildStation($movedFrom));
})->with([
    'without the card of the city' => [['riga', 'airlift'], ['goteborg'], null],
    'where one stands already' => [['porto'], ['goteborg', 'porto'], null],
    'where one of all 6 stands already' => [['porto'], ['goteborg', 'porto', 'accra', 'hanoi', 'denver', 'cebu'], 'accra'],
    'with a move while one is left' => [['porto'], ['goteborg', 'accra'], 'accra'],
]);

test('R5.6 a treatment takes 1 piece of one fever, or all of them when that fever is cured', function (array $cured, int $taken, array $after) {
    $state = ($this->position)('porto', pieces: ['porto' => ['glass' => 3, 'moss' => 2], 'riga' => ['glass' => 1]], cured: $cured);

    $transition = $this->engine->apply($state, 0, new Treat(Fever::Glass));

    expect($transition->events)->toEqual([
        new GameEvent('fever_treated', ['seat' => 0, 'cityId' => 'porto', 'fever' => 'glass', 'pieces' => $taken]),
    ]);
    expect($transition->state)->toEqual($state->with(actionsLeft: 3, pieces: $after));
})->with([
    'not cured' => [[], 1, ['porto' => ['glass' => 2, 'moss' => 2], 'riga' => ['glass' => 1]]],
    'another fever is cured' => [[Fever::Moss], 1, ['porto' => ['glass' => 2, 'moss' => 2], 'riga' => ['glass' => 1]]],
    'cured' => [[Fever::Glass], 3, ['porto' => ['moss' => 2], 'riga' => ['glass' => 1]]],
]);

test('R5.6 the fevers to treat are listed in the same order, however the stored pieces are ordered', function (array $pieces) {
    expect(MatchFixture::legal(($this->position)('porto', pieces: ['porto' => $pieces]), Treat::class))
        ->toEqual([new Treat(Fever::Ember), new Treat(Fever::Moss), new Treat(Fever::Static)]);
})->with([
    'as they came' => [['static' => 1, 'ember' => 2, 'moss' => 3]],
    'as MySQL stores them' => [['moss' => 3, 'ember' => 2, 'static' => 1]],
]);

test('R5.6 each fever in the city needs a treatment of its own, and one that is not there is refused', function () {
    $state = ($this->position)('porto', pieces: ['porto' => ['glass' => 1, 'moss' => 1], 'riga' => ['static' => 1]]);

    expect(MatchFixture::legal($state, Treat::class))->toEqual([new Treat(Fever::Glass), new Treat(Fever::Moss)]);
    MatchFixture::refuses($state, 0, new Treat(Fever::Static), new Treat(Fever::Ember));

    $first = $this->engine->apply($state, 0, new Treat(Fever::Glass))->state;

    expect($first->pieces)->toBe(['porto' => ['moss' => 1], 'riga' => ['static' => 1]]);
    MatchFixture::refuses($first, 0, new Treat(Fever::Glass));

    $second = $this->engine->apply($first, 0, new Treat(Fever::Moss))->state;

    expect($second->pieces)->toBe(['riga' => ['static' => 1]])
        ->and(MatchFixture::legal($second, Treat::class))->toBe([]);
});

test('R5.7 R13.4 a card is given or taken after a yes, and nothing is spent before that', function (array $cards, array $otherCards, int $giver, int $receiver, array $cardsAfter, array $otherCardsAfter) {
    $state = ($this->meeting)($cards, $otherCards);
    $share = new ShareKnowledge('porto', $giver, $receiver);

    $asked = $this->engine->apply($state, 0, $share);

    expect(MatchFixture::legal($state, ShareKnowledge::class))->toEqual([$share])
        ->and($asked->events)->toEqual([
            new GameEvent('share_asked', ['seat' => 0, 'askedSeat' => 1, 'card' => 'porto', 'giver' => $giver, 'receiver' => $receiver]),
        ]);
    expect($asked->state)->toEqual($state->with(question: new Question(0, 1, $share)));

    $agreed = $this->engine->apply($asked->state, 1, new Answer(true));

    expect($agreed->events)->toEqual([
        new GameEvent('card_shared', ['giver' => $giver, 'receiver' => $receiver, 'card' => 'porto']),
    ]);
    expect($agreed->state)->toEqual($state->with(actionsLeft: 3)->withSeat(0, cards: $cardsAfter)->withSeat(1, cards: $otherCardsAfter));
})->with([
    'give' => [['airlift', 'porto', 'riga'], ['cebu'], 0, 1, ['airlift', 'riga'], ['cebu', 'porto']],
    'take' => [['riga'], ['airlift', 'porto', 'cebu'], 1, 0, ['riga', 'porto'], ['airlift', 'cebu']],
]);

test('R5.7 R13.4 after a no the turn goes on as before, and the same question can be asked again', function (array $cards, array $otherCards, int $giver, int $receiver) {
    $state = ($this->meeting)($cards, $otherCards);
    $share = new ShareKnowledge('porto', $giver, $receiver);

    $refused = $this->engine->apply($this->engine->apply($state, 0, $share)->state, 1, new Answer(false));

    expect($refused->events)->toEqual([new GameEvent('share_refused', ['seat' => 1])]);
    expect($refused->state)->toEqual($state);
    expect($this->engine->apply($refused->state, 0, $share)->state->question)->toEqual(new Question(0, 1, $share));
})->with([
    'give' => [['porto', 'riga'], ['cebu'], 0, 1],
    'take' => [['riga'], ['porto', 'cebu'], 1, 0],
]);

test('R13.4 while a question waits, only the player who was asked can act, with a yes or a no', function () {
    // Without the question, seat 0 could take every one of these actions but the last three.
    $state = ($this->meeting)(
        ['porto', 'riga', 'athens', 'dublin', 'prague'],
        ['cebu'],
        stations: ['goteborg', 'porto'],
        pieces: ['porto' => ['glass' => 1]],
    )->withSeat(2, cityId: 'porto');
    $share = new ShareKnowledge('porto', 0, 1);
    $others = [
        $share,
        new ShareKnowledge('porto', 0, 2),
        new Move(MoveKind::DriveOrFerry, 'dublin'),
        new Move(MoveKind::DirectFlight, 'riga'),
        new Move(MoveKind::CharterFlight, 'perth'),
        new Move(MoveKind::ShuttleFlight, 'goteborg'),
        new Treat(Fever::Glass),
        new FindCure(Fever::Glass, ['porto', 'riga', 'athens', 'dublin', 'prague']),
        new Pass,
        new BuildStation(null),
        new GoOn,
        new Discard('porto'),
    ];

    expect(array_filter($others, fn (Action $action) => in_array($action, $this->engine->legalActions($state, 0))))->toHaveCount(9);

    $asked = $this->engine->apply($state, 0, $share)->state;

    expect($this->engine->legalActions($asked, 0))->toBe([])
        ->and($this->engine->legalActions($asked, 1))->toEqual([new Answer(true), new Answer(false)])
        ->and($this->engine->legalActions($asked, 2))->toBe([]);

    MatchFixture::refuses($asked, 0, new Answer(true), new Answer(false), ...$others);
    MatchFixture::refuses($asked, 1, ...$others);
    MatchFixture::refuses($asked, 2, new Answer(true), new Answer(false), ...$others);
});

test('R13.4 an answer is refused when no question waits, also a second one', function (bool $isYes) {
    $state = ($this->meeting)(['porto'], ['cebu']);
    $answered = $this->engine->apply($this->engine->apply($state, 0, new ShareKnowledge('porto', 0, 1))->state, 1, new Answer($isYes))->state;

    foreach ([$state, $answered] as $withoutQuestion) {
        MatchFixture::refuses($withoutQuestion, 0, new Answer(true), new Answer(false));
        MatchFixture::refuses($withoutQuestion, 1, new Answer(true), new Answer(false));
    }
})->with(['after a yes' => true, 'after a no' => false]);

test('R5.7 a share that the rules do not allow is refused', function (string $otherCityId, array $cards, array $otherCards, ShareKnowledge $share) {
    $state = ($this->meeting)($cards, $otherCards)->withSeat(1, cityId: $otherCityId);

    expect(MatchFixture::legal($state, ShareKnowledge::class))->not->toContainEqual($share);
    MatchFixture::refuses($state, 0, $share);
})->with([
    'give to a player in another city' => ['riga', ['porto'], [], new ShareKnowledge('porto', 0, 1)],
    'take from a player in another city' => ['riga', [], ['porto', 'riga'], new ShareKnowledge('porto', 1, 0)],
    'give the card of another city' => ['porto', ['porto', 'riga'], [], new ShareKnowledge('riga', 0, 1)],
    'take the card of another city' => ['porto', ['porto'], ['riga'], new ShareKnowledge('riga', 1, 0)],
    'give an event' => ['porto', ['airlift'], [], new ShareKnowledge('airlift', 0, 1)],
    'give a card that nobody holds' => ['porto', ['riga'], [], new ShareKnowledge('porto', 0, 1)],
    'take a card the player holds already' => ['porto', ['porto'], [], new ShareKnowledge('porto', 1, 0)],
    'give to oneself' => ['porto', ['porto'], [], new ShareKnowledge('porto', 0, 0)],
]);

test('R5.7 R6.3 the receiver of an eighth card discards or plays an event before the turn goes on', function (int $actionsLeft, Phase $phase, Action $next) {
    $hand = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi'];
    $state = ($this->meeting)(['porto'], $hand, actionsLeft: $actionsLeft);

    $asked = $this->engine->apply($state, 0, new ShareKnowledge('porto', 0, 1))->state;
    $shared = $this->engine->apply($asked, 1, new Answer(true))->state;

    expect($shared->phase)->toBe($phase)
        ->and($this->engine->legalActions($shared, 0))->toBe([])
        ->and(MatchFixture::legal($shared, Discard::class, 1))->toEqual(array_map(fn (string $card) => new Discard($card), [...$hand, 'porto']))
        ->and(MatchFixture::legal($shared, PlayEvent::class, 1))->toHaveCount(3 * 47)->each->toHaveProperty('event', Event::Airlift)
        ->and($this->engine->legalActions($shared, 1))->toHaveCount(8 + 3 * 47);
    MatchFixture::refuses($shared, 0, new Pass, new GoOn);
    MatchFixture::refuses($shared, 1, new Pass, new GoOn);

    $discarded = $this->engine->apply($shared, 1, new Discard('tunis'))->state;

    expect($discarded->seats[1]->cards)->toBe(['havana', 'cebu', 'busan', 'dakar', 'airlift', 'hanoi', 'porto'])
        ->and($discarded->actionsLeft)->toBe($actionsLeft - 1)
        ->and($this->engine->legalActions($discarded, 0))->toContainEqual($next)
        ->and($this->engine->legalActions($discarded, 1))->toHaveCount(3 * 47)->each->toBeInstanceOf(PlayEvent::class);
})->with([
    'with actions left' => [4, Phase::Actions, new Pass],
    'as the fourth action' => [1, Phase::Draw, new GoOn],
]);

test('R5.8 five cards of one colour cure that fever, in a research station of any region', function (string $cityId) {
    $state = ($this->position)(
        $cityId,
        ['riga', 'airlift', 'athens', 'cebu', 'porto', 'dublin', 'prague'],
        stations: ['goteborg', $cityId],
        playerDiscard: ['busan'],
        pieces: ['riga' => ['glass' => 2]],
        cured: [Fever::Moss],
    );
    $cards = ['athens', 'dublin', 'porto', 'prague', 'riga'];

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, $cards));

    expect($transition->events)->toEqual([
        new GameEvent('cure_found', ['seat' => 0, 'fever' => 'glass', 'cards' => $cards]),
    ]);
    expect($transition->state)->toEqual($state
        ->with(actionsLeft: 3, cured: [Fever::Moss, Fever::Glass], playerDiscard: ['busan', ...$cards])
        ->withSeat(0, cards: ['airlift', 'cebu']));
})->with(['its own region' => 'krakow', 'another region' => 'hanoi']);

test('R5.8 a player with more than five cards of the colour chooses which five to use, in any order', function (array $cards, int $choices) {
    $state = ($this->position)('goteborg', $cards, pieces: ['riga' => ['glass' => 1]]);

    $legal = MatchFixture::legal($state, FindCure::class);

    expect($legal)->toHaveCount($choices)
        ->and(array_unique(array_map(fn (FindCure $action) => implode(' ', $action->cards), $legal)))->toHaveCount($choices);

    foreach ($legal as $action) {
        expect(array_unique($action->cards))->toHaveCount(5)
            ->and(array_diff($action->cards, $cards))->toBe([]);
    }

    $after = $this->engine->apply($state, 0, new FindCure(Fever::Glass, ['riga', 'porto', 'athens', 'prague', 'dublin']))->state;

    expect($after->seats[0]->cards)->toBe(array_values(array_diff($cards, ['riga', 'porto', 'athens', 'prague', 'dublin'])))
        ->and($after->playerDiscard)->toEqualCanonicalizing(['riga', 'porto', 'athens', 'prague', 'dublin']);
})->with([
    'five' => [['riga', 'porto', 'athens', 'prague', 'dublin'], 1],
    'six' => [['riga', 'porto', 'helsinki', 'athens', 'prague', 'dublin'], 6],
    'seven' => [['riga', 'porto', 'helsinki', 'athens', 'prague', 'dublin', 'krakow'], 21],
]);

test('R5.8 a cure that the rules do not allow is refused', function (string $cityId, array $cards, array $cured, array $payment) {
    $state = ($this->position)($cityId, $cards, stations: ['goteborg'], cured: $cured);

    MatchFixture::refuses($state, 0, new FindCure(Fever::Glass, $payment));
})->with([
    'without a station' => ['porto', ['riga', 'porto', 'athens', 'prague', 'dublin'], [], ['riga', 'porto', 'athens', 'prague', 'dublin']],
    'with four cards' => ['goteborg', ['riga', 'porto', 'athens', 'prague'], [], ['riga', 'porto', 'athens', 'prague']],
    'with six cards' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'dublin', 'krakow'], [], ['riga', 'porto', 'athens', 'prague', 'dublin', 'krakow']],
    'with an event among them' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'airlift'], [], ['riga', 'porto', 'athens', 'prague', 'airlift']],
    'with a card twice' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'dublin'], [], ['riga', 'riga', 'porto', 'athens', 'prague']],
    'with two colours' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'cebu'], [], ['riga', 'porto', 'athens', 'prague', 'cebu']],
    'with five cards of another colour' => ['goteborg', ['cebu', 'perth', 'hanoi', 'busan', 'sapporo'], [], ['cebu', 'perth', 'hanoi', 'busan', 'sapporo']],
    'with a card that is not in the hand' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'dublin'], [], ['krakow', 'porto', 'athens', 'prague', 'dublin']],
    'for a fever that is cured' => ['goteborg', ['riga', 'porto', 'athens', 'prague', 'dublin'], [Fever::Glass], ['riga', 'porto', 'athens', 'prague', 'dublin']],
]);

test('R5.10 a fever is eradicated when the last piece goes, but only when it is cured', function (array $cured, array $pieces, bool $isEradicated) {
    $state = ($this->position)('porto', pieces: $pieces, cured: $cured);

    $transition = $this->engine->apply($state, 0, new Treat(Fever::Glass));

    expect(array_slice($transition->events, 1))->toEqual($isEradicated ? [new GameEvent('fever_eradicated', ['fever' => 'glass'])] : [])
        ->and($transition->state->isEradicated(Fever::Glass))->toBe($isEradicated)
        ->and($transition->state->isEradicated(Fever::Moss))->toBeFalse();
})->with([
    'cured' => [[Fever::Glass], ['porto' => ['glass' => 2, 'moss' => 1]], true],
    'cured, with a piece in another city' => [[Fever::Glass], ['porto' => ['glass' => 2], 'riga' => ['glass' => 1]], false],
    'not cured' => [[Fever::Moss], ['porto' => ['glass' => 1, 'moss' => 1]], false],
]);

test('R5.10 a cure eradicates the fever at once when no piece of it is on the board', function () {
    $state = ($this->position)('goteborg', ['riga', 'porto', 'athens', 'prague', 'dublin'], pieces: ['porto' => ['moss' => 3]]);

    $transition = $this->engine->apply($state, 0, new FindCure(Fever::Glass, ['riga', 'porto', 'athens', 'prague', 'dublin']));

    expect(array_column($transition->events, 'type'))->toBe(['cure_found', 'fever_eradicated'])
        ->and($transition->events[1]->data)->toBe(['fever' => 'glass'])
        ->and($transition->state->isEradicated(Fever::Glass))->toBeTrue()
        ->and($transition->state->isWon())->toBeFalse();
});

test('R4.1 each of the actions in a city costs one, and the fourth leads to the draw', function (Action $action, string $cityId) {
    foreach ([[4, 3, Phase::Actions], [1, 0, Phase::Draw]] as [$before, $after, $phase]) {
        $state = ($this->position)(
            $cityId,
            ['porto', 'riga', 'athens', 'prague', 'dublin'],
            actionsLeft: $before,
            pieces: ['porto' => ['glass' => 2]],
        )->withSeat(1, cityId: 'porto');

        $state = $this->engine->apply($state, 0, $action)->state;

        if ($action instanceof ShareKnowledge) {
            $state = $this->engine->apply($state, 1, new Answer(true))->state;
        }

        expect([$state->actionsLeft, $state->phase, $state->activeSeat])->toBe([$after, $phase, 0]);
    }
})->with([
    'build' => [new BuildStation(null), 'porto'],
    'treat' => [new Treat(Fever::Glass), 'porto'],
    'share' => [new ShareKnowledge('porto', 0, 1), 'porto'],
    'cure' => [new FindCure(Fever::Glass, ['porto', 'riga', 'athens', 'prague', 'dublin']), 'goteborg'],
]);
