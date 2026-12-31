<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = new Engine(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json'));

    // Seat 0 of three is about to draw. The board has no pieces, and the infection discard pile is empty. The roles change nothing in these tests.
    $this->position = fn (array $playerDeck, array $cards = [], mixed ...$changes): GameState => MatchFixture::withRoles($this->engine->start(3, Difficulty::Standard, 'alpha')->state, Role::ContingencyPlanner, Role::Scientist, Role::Researcher)
        ->with(...[
            'activeSeat' => 0,
            'actionsLeft' => 0,
            'fevers' => [
                'americas' => Fever::Ember,
                'europe' => Fever::Glass,
                'africa-and-the-gulf' => Fever::Moss,
                'asia-and-the-pacific' => Fever::Static,
            ],
            'playerDeck' => $playerDeck,
            'infectionDeck' => ['denver', 'porto', 'accra', 'perth'],
            'infectionDiscard' => [],
            'pieces' => [],
            'phase' => Phase::Draw,
            ...$changes,
        ])
        ->withSeat(0, cards: $cards)
        ->withSeat(1, cards: []);

    $this->goOn = fn (GameState $state): Transition => $this->engine->apply($state, 0, new GoOn);

    // The legal actions without the events, which must all be Airlifts, one for each of three pawns and the 47 cities where it is not.
    $this->besidesAirlift = function (GameState $state, int $seat): array {
        [$events, $others] = [[], []];

        foreach ($this->engine->legalActions($state, $seat) as $action) {
            $action instanceof PlayEvent ? $events[] = $action->event : $others[] = $action;
        }

        expect($events)->toBe(array_fill(0, 3 * 47, Event::Airlift));

        return $others;
    };

    // The phase and the types of the events after each action of a turn that ends its actions at once.
    $this->turn = function (GameState $state): array {
        $transition = $this->engine->apply($state->with(phase: Phase::Actions, actionsLeft: 4), 0, new Pass);
        $steps = [[$transition->state->phase, array_column($transition->events, 'type')]];

        while ($transition->state->phase !== Phase::Actions) {
            $transition = ($this->goOn)($transition->state);
            $steps[] = [$transition->state->phase, array_column($transition->events, 'type')];
        }

        return [$transition, $steps];
    };
});

test('R4.1 R13.1 a turn without an epidemic waits before the draw, after it and before each infection card', function () {
    [$transition, $steps] = ($this->turn)(($this->position)(['riga', 'forecast', 'tunis'], ['havana']));

    expect($steps)->toBe([
        [Phase::Draw, ['passed']],
        [Phase::Spread, ['cards_drawn']],
        [Phase::InfectionCard, ['spread_started']],
        [Phase::InfectionCard, ['city_infected']],
        [Phase::Actions, ['city_infected', 'turn_started']],
    ]);
    expect($transition->events[1])->toEqual(new GameEvent('turn_started', ['seat' => 1]))
        ->and($transition->state->activeSeat)->toBe(1)
        ->and($transition->state->actionsLeft)->toBe(4)
        ->and($transition->state->seats[0]->cards)->toBe(['havana', 'riga', 'forecast']);
});

test('R4.1 R7.5 R13.1 two Epidemic cards in one draw are carried out one after the other, with a pause in and between them', function () {
    [$transition, $steps] = ($this->turn)(($this->position)(['epidemic', 'epidemic', 'tunis']));

    // Perth and then Accra are drawn from the bottom and put on top, so both break out in the infection step.
    expect($steps)->toBe([
        [Phase::Draw, ['passed']],
        [Phase::Intensify, ['cards_drawn', 'rate_increased', 'city_infected']],
        [Phase::SecondEpidemic, ['infection_shuffled']],
        [Phase::Intensify, ['rate_increased', 'city_infected']],
        [Phase::Spread, ['infection_shuffled']],
        [Phase::InfectionCard, ['spread_started']],
        [Phase::InfectionCard, ['city_infected', 'outbreak']],
        [Phase::Actions, ['city_infected', 'outbreak', 'turn_started']],
    ]);
    expect($transition->state->infectionStep)->toBe(3)
        ->and($transition->state->infectionDiscard)->toBe(['accra', 'perth'])
        ->and($transition->state->infectionDeck)->toBe(['denver', 'porto'])
        ->and($transition->state->playerDeck)->toBe(['tunis'])
        ->and($transition->state->playerDiscard)->toBe([])
        ->and($transition->state->seats[0]->cards)->toBe([]);
});

test('R13.1 only the seat whose turn it is can go on, and only when its actions are over', function (Phase $phase) {
    $state = ($this->position)(['riga', 'porto'], phase: $phase, infectionCardsLeft: 1);

    expect($this->engine->legalActions($state, 0))->toEqual([new GoOn])
        ->and($this->engine->legalActions($state, 1))->toBe([]);

    MatchFixture::refuses($state, 1, new GoOn);
    MatchFixture::refuses($state, 0, new Pass, new Move(MoveKind::DriveOrFerry, 'rotterdam'), new Discard('riga'));
    MatchFixture::refuses($state->with(phase: Phase::Actions, actionsLeft: 4), 0, new GoOn);
})->with([Phase::Draw, Phase::Intensify, Phase::SecondEpidemic, Phase::Spread, Phase::InfectionCard]);

test('R6.1 the player draws the top 2 cards together, and the discard pile is not touched', function (array $deck, array $deckLeft) {
    $state = ($this->position)($deck, ['havana'], playerDiscard: ['cebu', 'airlift']);

    $transition = ($this->goOn)($state);

    expect($transition->events)->toEqual([new GameEvent('cards_drawn', ['seat' => 0, 'cards' => ['riga', 'forecast']])]);
    expect($transition->state)->toEqual($state
        ->with(playerDeck: $deckLeft, phase: Phase::Spread)
        ->withSeat(0, cards: ['havana', 'riga', 'forecast']));
})->with([
    'with cards left' => [['riga', 'forecast', 'tunis', 'porto'], ['tunis', 'porto']],
    'R1.5 the last two' => [['riga', 'forecast'], []],
]);

test('R1.5 R6.1 the match is lost when fewer than 2 player cards are left, and the last one is not drawn', function (array $deck, int $cardsLeft) {
    $state = ($this->position)($deck, ['havana'], playerDiscard: ['cebu', 'airlift', 'tunis']);

    $transition = ($this->goOn)($state);

    expect($transition->events)->toEqual([new GameEvent('match_lost', ['reason' => 'player-cards', 'seat' => 0, 'cardsLeft' => $cardsLeft])]);
    expect($transition->state)->toEqual($state->with(loss: Loss::PlayerCards));
})->with([
    'one left' => [['riga'], 1],
    'none left' => [[], 0],
]);

test('R6.2 an epidemic is carried out to its end before the hand limit is checked, wherever its card is in the draw', function (array $draw) {
    $hand = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi'];

    $drawn = ($this->goOn)(($this->position)($draw, $hand))->state;

    expect($drawn->phase)->toBe(Phase::Intensify)
        ->and($drawn->seats[0]->cards)->toBe([...$hand, 'riga'])
        ->and($this->engine->legalActions($drawn, 0))->toEqual([new GoOn]);

    $carriedOut = ($this->goOn)($drawn)->state;

    expect($carriedOut->phase)->toBe(Phase::Spread)
        ->and(($this->besidesAirlift)($carriedOut, 0))->toEqual([
            new Discard('havana'), new Discard('cebu'), new Discard('tunis'), new Discard('busan'),
            new Discard('dakar'), new Discard('airlift'), new Discard('hanoi'), new Discard('riga'),
        ]);
})->with([
    'the Epidemic card first' => [['epidemic', 'riga']],
    'the Epidemic card last' => [['riga', 'epidemic']],
]);

test('R6.2 a hand over the limit waits while an epidemic is carried out', function () {
    $state = ($this->position)([], ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi', 'riga'], phase: Phase::Intensify, epidemicsLeft: 1);

    expect($this->engine->legalActions($state, 0))->toEqual([new GoOn])
        ->and(($this->besidesAirlift)($state->with(phase: Phase::SecondEpidemic), 0))->toEqual([new GoOn]);
});

test('R6.3 a player with 9 cards discards one at a time, or plays an event, until 7 are left, and nobody can do anything else before that', function () {
    $cards = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi', 'riga', 'forecast'];
    $state = ($this->position)(['porto', 'perth'], $cards, phase: Phase::Spread, playerDiscard: ['accra']);

    // Airlift for each of three pawns and the 47 cities where it is not, and Forecast.
    expect(array_slice($this->engine->legalActions($state, 0), 3 * 47))->toEqual([
        new PlayEvent(Event::Forecast),
        new Discard('havana'), new Discard('cebu'), new Discard('tunis'), new Discard('busan'), new Discard('dakar'),
        new Discard('airlift'), new Discard('hanoi'), new Discard('riga'), new Discard('forecast'),
    ])->and($this->engine->legalActions($state, 1))->toBe([]);

    MatchFixture::refuses($state, 0, new GoOn, new Pass, new Move(MoveKind::DriveOrFerry, 'rotterdam'), new Discard('porto'));
    MatchFixture::refuses($state, 1, new GoOn, new Discard('havana'));

    $first = $this->engine->apply($state, 0, new Discard('airlift'));

    expect($first->events)->toEqual([new GameEvent('card_discarded', ['seat' => 0, 'card' => 'airlift'])]);
    MatchFixture::refuses($first->state, 0, new GoOn);

    $second = $this->engine->apply($first->state, 0, new Discard('havana'));

    expect($second->state)->toEqual($state
        ->with(playerDiscard: ['accra', 'airlift', 'havana'])
        ->withSeat(0, cards: ['cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'riga', 'forecast']));
    expect($this->engine->legalActions($second->state, 0))->toEqual([new PlayEvent(Event::Forecast), new GoOn]);
});

test('R6.3 the hand limit also holds for a player whose turn it is not', function () {
    $state = ($this->position)(['porto', 'perth'], phase: Phase::Actions, actionsLeft: 3)
        ->withSeat(1, cards: ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi', 'riga']);

    expect($this->engine->legalActions($state, 0))->toBe([])
        ->and(($this->besidesAirlift)($state, 1))->toHaveCount(8)->each->toBeInstanceOf(Discard::class);

    MatchFixture::refuses($state, 0, new Pass);
    MatchFixture::refuses($state, 1, new Pass, new GoOn);

    $after = $this->engine->apply($state, 1, new Discard('riga'))->state;

    expect($after->activeSeat)->toBe(0)
        ->and($after->phase)->toBe(Phase::Actions)
        ->and($after->actionsLeft)->toBe(3)
        ->and($this->engine->legalActions($after, 0))->toContainEqual(new Pass)
        ->and(($this->besidesAirlift)($after, 1))->toBe([]);
});

test('R7.1 R7.4 an epidemic moves the infection rate one step, and its card leaves the match without another in its place', function () {
    $transition = ($this->goOn)(($this->position)(['riga', 'epidemic', 'tunis'], ['havana'], infectionStep: 3));

    expect($transition->events)->toEqual([
        new GameEvent('cards_drawn', ['seat' => 0, 'cards' => ['riga', 'epidemic']]),
        new GameEvent('rate_increased', ['step' => 4, 'rate' => 3]),
        new GameEvent('city_infected', ['cityId' => 'perth', 'fever' => 'static', 'pieces' => 3, 'epidemic' => true, 'isProtected' => false]),
    ]);
    expect($transition->state->infectionStep)->toBe(4)
        ->and($transition->state->seats[0]->cards)->toBe(['havana', 'riga'])
        ->and($transition->state->playerDeck)->toBe(['tunis'])
        ->and($transition->state->playerDiscard)->toBe([]);
});

test('R7.3 the infection discard pile is shuffled onto the deck, and the rest of the deck stays as it was below', function () {
    $discard = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'riga', 'athens', 'muscat', 'luanda'];
    $state = ($this->position)([], phase: Phase::Intensify, infectionDiscard: $discard, shuffleCount: 9);

    $transition = ($this->goOn)($state);

    expect($transition->events)->toEqual([new GameEvent('infection_shuffled', ['cards' => 10])]);
    expect($transition->state->infectionDiscard)->toBe([])
        ->and($transition->state->shuffleCount)->toBe(10)
        ->and($transition->state->phase)->toBe(Phase::Spread)
        ->and($transition->state->infectionDeck)->toHaveCount(14)
        ->and(array_slice($transition->state->infectionDeck, 0, 10))->toEqualCanonicalizing($discard)
        ->and(array_slice($transition->state->infectionDeck, 10))->toBe(['denver', 'porto', 'accra', 'perth']);
});

test('R7.3 the order after the shuffle is the same for the same seed, and differs between seeds and between shuffles', function () {
    $order = fn (string $seed, int $shuffleCount): array => ($this->goOn)(($this->position)(
        [],
        phase: Phase::Intensify,
        seed: $seed,
        shuffleCount: $shuffleCount,
        infectionDiscard: ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'riga', 'athens', 'muscat', 'luanda'],
    ))->state->infectionDeck;

    expect($order('alpha', 9))->toBe($order('alpha', 9))
        ->not->toBe($order('beta', 9))
        ->not->toBe($order('alpha', 10));
});

test('R7.5 the second epidemic in a draw draws a bottom card of its own', function () {
    $first = ($this->goOn)(($this->position)(['epidemic', 'epidemic']));
    $second = ($this->goOn)(($this->goOn)($first->state)->state);

    expect($first->events[2]->data['cityId'])->toBe('perth')
        ->and($second->events)->toEqual([
            new GameEvent('rate_increased', ['step' => 3, 'rate' => 2]),
            new GameEvent('city_infected', ['cityId' => 'accra', 'fever' => 'moss', 'pieces' => 3, 'epidemic' => true, 'isProtected' => false]),
        ])
        ->and($second->state->infectionDiscard)->toBe(['accra'])
        ->and($second->state->infectionDeck)->toBe(['perth', 'denver', 'porto']);
});

test('R1.2 R1.3 R1.4 R1.5 a finished match has no legal action, and every action is refused', function (Phase $phase, array $result) {
    $state = ($this->position)(['riga', 'porto'], ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'airlift', 'hanoi', 'riga'], ...['phase' => $phase, ...$result]);

    foreach ([0, 1, 2] as $seat) {
        expect($this->engine->legalActions($state, $seat))->toBe([]);

        MatchFixture::refuses($state, $seat, new GoOn, new Pass, new Move(MoveKind::DriveOrFerry, 'rotterdam'), new Discard('havana'));
    }
})->with([
    'lost by outbreaks' => [Phase::InfectionCard, ['loss' => Loss::Outbreaks]],
    'lost by pieces' => [Phase::SecondEpidemic, ['loss' => Loss::Pieces]],
    'lost by player cards' => [Phase::Draw, ['loss' => Loss::PlayerCards]],
    'won' => [Phase::Actions, ['cured' => Fever::cases()]],
    'won with the last action' => [Phase::Draw, ['cured' => Fever::cases()]],
]);

test('R7.3 every epidemic puts a known layer on top of those before it, and turned cards leave the top one', function () {
    $state = ($this->position)(['epidemic', 'epidemic', 'tunis'], infectionDiscard: ['havana', 'cebu']);
    $layers = [];

    do {
        $state = ($this->goOn)($state)->state;
        $layers[] = $state->knownLayers;
    } while ($state->phase !== Phase::Actions);

    // Perth joins the two in the discard pile, and Accra is alone in the second epidemic. Then the infection step turns two.
    expect($layers)->toBe([[], [3], [3], [1, 3], [1, 3], [3], [2]]);
});

test('R7.2 the bottom card of an epidemic leaves the lowest known layer only when that layer is the bottom of the deck', function (array $before, array $after) {
    $state = ($this->position)(['epidemic', 'riga'], knownLayers: $before);

    expect(($this->goOn)($state)->state->knownLayers)->toBe($after);
})->with([
    'cards below the layers' => [[1, 2], [1, 2]],
    'the last card of the lowest layer' => [[1, 3], [1, 2]],
    'a layer of one card' => [[3, 1], [3]],
]);
