<?php

use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\GameEvent;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Games\FourFevers\Transition;
use Tests\Unit\Games\FourFevers\MatchFixture;

beforeEach(function () {
    $this->engine = MatchFixture::engine();

    // Seat 0 of three has the turn. Two infection cards are discarded. The roles change nothing in these tests.
    $this->position = fn (array $hands, mixed ...$changes): GameState => MatchFixture::position([
        [Role::Scientist, 'porto', $hands[0] ?? []],
        [Role::ContingencyPlanner, 'perth', $hands[1] ?? []],
        [Role::Researcher, 'accra', $hands[2] ?? []],
    ], ...[
        'infectionDeck' => ['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar', 'busan', 'athens'],
        'infectionDiscard' => ['hanoi', 'luanda'],
        ...$changes,
    ]);

    // The events that a seat can play now.
    $this->playable = fn (GameState $state, int $seat): array => MatchFixture::legal($state, PlayEvent::class, $seat);

    $this->goOn = fn (GameState $state): Transition => $this->engine->apply($state, 0, new GoOn);
});

dataset('events', [
    'Airlift' => [new PlayEvent(Event::Airlift, cityId: 'riga')],
    'Forecast' => [new PlayEvent(Event::Forecast)],
    'Government Grant' => [new PlayEvent(Event::GovernmentGrant, cityId: 'riga')],
    'One Quiet Night' => [new PlayEvent(Event::OneQuietNight)],
    'Resilient Population' => [new PlayEvent(Event::ResilientPopulation, cityId: 'hanoi')],
]);

dataset('pauses', [Phase::Actions, Phase::Draw, Phase::SecondEpidemic, Phase::Spread, Phase::InfectionCard]);

test('R10.1 R10.3 R13.1 R13.3 an event is played in each pause on anyone\'s turn, takes no action and goes to the discard pile', function (PlayEvent $play, Phase $phase) {
    foreach ([0, 1] as $seat) {
        $state = ($this->position)([$seat => ['tunis', $play->event->value]], phase: $phase, epidemicsLeft: 1, infectionCardsLeft: 1, playerDiscard: ['busan']);

        $transition = $this->engine->apply($state, $seat, $play);

        expect($transition->events[0])->toEqual(new GameEvent('event_played', ['seat' => $seat, 'event' => $play->event->value, 'leftMatch' => false]))
            ->and($transition->state->seats[$seat]->cards)->toBe(['tunis'])
            ->and($transition->state->playerDiscard)->toBe(['busan', $play->event->value])
            ->and([$transition->state->phase, $transition->state->activeSeat, $transition->state->actionsLeft])->toBe([$phase, 0, 4]);
    }
})->with('events')->with('pauses');

test('R10.1 an event is refused for a player who does not hold it, and a second time', function (PlayEvent $play) {
    $state = ($this->position)([1 => [$play->event->value]]);

    MatchFixture::refuses($state, 0, $play);
    MatchFixture::refuses($state, 2, $play);
    MatchFixture::refuses($state, 3, $play);

    $played = $this->engine->apply($state, 1, $play)->state->with(forecastSeat: null);

    MatchFixture::refuses($played, 1, $play);
})->with('events');

test('R10.1 an event with the choices of another is refused', function (PlayEvent $play) {
    $state = ($this->position)([['airlift', 'forecast', 'government-grant', 'one-quiet-night', 'resilient-population']]);

    MatchFixture::refuses($state, 0, $play);
})->with([
    'Airlift without a city' => [new PlayEvent(Event::Airlift)],
    'Forecast with a city' => [new PlayEvent(Event::Forecast, cityId: 'riga')],
    'Government Grant with a pawn' => [new PlayEvent(Event::GovernmentGrant, pawn: 1, cityId: 'riga')],
    'One Quiet Night with a pawn' => [new PlayEvent(Event::OneQuietNight, pawn: 0)],
    'Resilient Population without a card' => [new PlayEvent(Event::ResilientPopulation)],
]);

test('R10.2 R10.8 R13.1 between Infect and Intensify only Resilient Population can be played, also on the card that was just drawn', function () {
    $state = ($this->position)(
        [['airlift', 'forecast', 'government-grant'], ['one-quiet-night', 'resilient-population']],
        phase: Phase::Draw,
        playerDeck: ['epidemic', 'accra', 'tunis'],
        infectionDiscard: ['hanoi'],
    );
    $infected = ($this->goOn)($state)->state;

    expect($infected->phase)->toBe(Phase::Intensify)
        ->and($this->engine->legalActions($infected, 0))->toEqual([new GoOn])
        ->and($this->engine->legalActions($infected, 1))->toEqual([
            new PlayEvent(Event::ResilientPopulation, cityId: 'hanoi'),
            new PlayEvent(Event::ResilientPopulation, cityId: 'athens'),
        ]);
    MatchFixture::refuses($infected, 0, new PlayEvent(Event::Airlift, cityId: 'riga'), new PlayEvent(Event::Forecast), new PlayEvent(Event::GovernmentGrant, cityId: 'riga'));
    MatchFixture::refuses($infected, 1, new PlayEvent(Event::OneQuietNight));

    $removed = $this->engine->apply($infected, 1, new PlayEvent(Event::ResilientPopulation, cityId: 'athens'));

    expect($removed->events)->toEqual([
        new GameEvent('event_played', ['seat' => 1, 'event' => 'resilient-population', 'leftMatch' => false]),
        new GameEvent('infection_card_removed', ['seat' => 1, 'cityId' => 'athens']),
    ]);
    expect($removed->state)->toEqual($infected
        ->with(infectionDiscard: ['hanoi'], playerDiscard: ['resilient-population'])
        ->withSeat(1, cards: ['one-quiet-night']));
    expect(($this->goOn)($removed->state)->state->infectionDeck)->toBe(['hanoi', 'denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar', 'busan']);
});

test('R10.8 R7.3 when Resilient Population takes the only card before Intensify, the infection deck stays as it is', function () {
    $state = ($this->position)([['resilient-population']], phase: Phase::Intensify, infectionDiscard: ['hanoi']);

    $removed = $this->engine->apply($state, 0, new PlayEvent(Event::ResilientPopulation, cityId: 'hanoi'))->state;
    $intensified = ($this->goOn)($removed);

    expect($intensified->events)->toEqual([new GameEvent('infection_shuffled', ['cards' => 0])])
        ->and($intensified->state->infectionDeck)->toBe($state->infectionDeck)
        ->and($intensified->state->phase)->toBe(Phase::Spread);
});

test('R10.8 a card that is not in the infection discard pile is refused', function (string $cityId) {
    $state = ($this->position)([['resilient-population']]);

    MatchFixture::refuses($state, 0, new PlayEvent(Event::ResilientPopulation, cityId: $cityId));
})->with(['in the deck' => 'denver', 'a city that does not exist' => 'atlantis']);

test('R10.8 R7.5 between two epidemics Resilient Population has no card to take, and has one again after the second Infect', function () {
    $state = ($this->position)([1 => ['resilient-population']], phase: Phase::Draw, playerDeck: ['epidemic', 'epidemic']);

    $first = ($this->goOn)($state)->state;
    $between = ($this->goOn)($first)->state;
    $second = ($this->goOn)($between)->state;
    $after = ($this->goOn)($second)->state;

    expect([$first->phase, $between->phase, $second->phase, $after->phase])->toBe([Phase::Intensify, Phase::SecondEpidemic, Phase::Intensify, Phase::Spread])
        ->and(($this->playable)($first, 1))->toHaveCount(3)
        ->and(($this->playable)($between, 1))->toBe([])
        ->and(($this->playable)($second, 1))->toEqual([new PlayEvent(Event::ResilientPopulation, cityId: 'busan')])
        ->and(($this->playable)($after, 1))->toBe([]);
    MatchFixture::refuses($between, 1, new PlayEvent(Event::ResilientPopulation, cityId: 'athens'));
});

test('R13.2 an event that was drawn together with an Epidemic card can be played from the next pause that allows it', function (array $deck) {
    $play = new PlayEvent(Event::OneQuietNight);
    $drawn = ($this->goOn)(($this->position)([], phase: Phase::Draw, playerDeck: $deck))->state;

    expect($drawn->phase)->toBe(Phase::Intensify)
        ->and($drawn->seats[0]->cards)->toBe(['one-quiet-night']);
    MatchFixture::refuses($drawn, 0, $play);

    $intensified = ($this->goOn)($drawn)->state;

    expect($intensified->phase)->toBe(Phase::Spread)
        ->and($this->engine->apply($intensified, 0, $play)->state->quietNights)->toBe(1);
})->with([
    'drawn first' => [['one-quiet-night', 'epidemic']],
    'drawn last' => [['epidemic', 'one-quiet-night']],
]);

test('R13.2 an event that was drawn without an epidemic can be played in the pause after the draw', function () {
    $drawn = ($this->goOn)(($this->position)([], phase: Phase::Draw, playerDeck: ['one-quiet-night', 'riga']))->state;

    expect($drawn->phase)->toBe(Phase::Spread)
        ->and($this->engine->apply($drawn, 0, new PlayEvent(Event::OneQuietNight))->state->quietNights)->toBe(1);
});

test('R10.4 Airlift moves the own pawn to any city at once', function () {
    $state = ($this->position)([1 => ['airlift']]);

    $transition = $this->engine->apply($state, 1, new PlayEvent(Event::Airlift, cityId: 'riga'));

    expect($transition->events)->toEqual([
        new GameEvent('event_played', ['seat' => 1, 'event' => 'airlift', 'leftMatch' => false]),
        new GameEvent('pawn_moved', ['seat' => 1, 'from' => 'perth', 'to' => 'riga', 'kind' => 'airlift', 'link' => null, 'card' => null]),
    ]);
    expect($transition->state)->toEqual($state->with(playerDiscard: ['airlift'])->withSeat(1, cityId: 'riga', cards: []));
    MatchFixture::refuses($state, 1, new PlayEvent(Event::Airlift, cityId: 'perth'), new PlayEvent(Event::Airlift, pawn: 0, cityId: 'porto'), new PlayEvent(Event::Airlift, cityId: 'atlantis'));
});

test('R10.4 R13.4 Airlift asks before the pawn of another player is moved, and is kept after a no', function (int $seat, int $askedSeat, Phase $phase) {
    $state = ($this->position)([$seat => ['tunis', 'airlift']], phase: $phase);
    $from = $state->seats[$askedSeat]->cityId;
    $play = new PlayEvent(Event::Airlift, pawn: $askedSeat, cityId: 'riga');

    $asked = $this->engine->apply($state, $seat, $play);

    expect($asked->events)->toEqual([
        new GameEvent('move_asked', ['seat' => $seat, 'askedSeat' => $askedSeat, 'kind' => 'airlift', 'cityId' => 'riga', 'card' => null]),
    ]);
    expect($asked->state)->toEqual($state->with(question: new Question($seat, $askedSeat, $play)));

    $refused = $this->engine->apply($asked->state, $askedSeat, new Answer(false));

    expect($refused->events)->toEqual([new GameEvent('move_refused', ['seat' => $askedSeat])]);
    expect($refused->state)->toEqual($state);

    $agreed = $this->engine->apply($asked->state, $askedSeat, new Answer(true));

    expect($agreed->events)->toEqual([
        new GameEvent('event_played', ['seat' => $seat, 'event' => 'airlift', 'leftMatch' => false]),
        new GameEvent('pawn_moved_by_other', ['seat' => $askedSeat, 'movedBy' => $seat, 'from' => $from, 'to' => 'riga', 'kind' => 'airlift', 'link' => null, 'card' => null]),
    ]);
    expect($agreed->state)->toEqual($state->with(playerDiscard: ['airlift'])->withSeat($seat, cards: ['tunis'])->withSeat($askedSeat, cityId: 'riga'));
})->with([
    'by the player who has the turn' => [0, 2, Phase::Actions],
    'by another player, for the pawn of the one who has the turn' => [1, 0, Phase::Actions],
    'by another player, for a third' => [2, 1, Phase::Spread],
]);

test('R13.1 R13.4 while a question waits, no other event can be played', function () {
    $state = ($this->position)([['airlift'], ['one-quiet-night'], ['forecast']]);

    $asked = $this->engine->apply($state, 0, new PlayEvent(Event::Airlift, pawn: 1, cityId: 'riga'))->state;

    expect($this->engine->legalActions($asked, 0))->toBe([])
        ->and($this->engine->legalActions($asked, 1))->toEqual([new Answer(true), new Answer(false)])
        ->and($this->engine->legalActions($asked, 2))->toBe([]);
    MatchFixture::refuses($asked, 1, new PlayEvent(Event::OneQuietNight));
    MatchFixture::refuses($asked, 2, new PlayEvent(Event::Forecast));
});

test('R10.5 R12.5 Forecast shows the top 6 infection cards to everyone, and the one who played it lays them back in any order', function () {
    $state = ($this->position)([['airlift'], ['forecast', 'one-quiet-night']]);
    $top = ['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar'];

    $shown = $this->engine->apply($state, 1, new PlayEvent(Event::Forecast));

    expect($shown->events)->toEqual([
        new GameEvent('event_played', ['seat' => 1, 'event' => 'forecast', 'leftMatch' => false]),
        new GameEvent('forecast_shown', ['seat' => 1, 'cards' => $top]),
    ]);
    expect($shown->state)->toEqual($state->with(playerDiscard: ['forecast'], forecastSeat: 1)->withSeat(1, cards: ['one-quiet-night']));

    $orders = $this->engine->legalActions($shown->state, 1);

    expect($orders)->toHaveCount(720)->toContainOnlyInstancesOf(OrderForecast::class)
        ->and($orders[0])->toEqual(new OrderForecast($top))
        ->and(array_unique(array_map(fn (OrderForecast $order) => implode(' ', $order->cards), $orders)))->toHaveCount(720)
        ->and($this->engine->legalActions($shown->state, 0))->toBe([])
        ->and($this->engine->legalActions($shown->state, 2))->toBe([]);

    $order = ['dakar', 'tunis', 'denver', 'havana', 'riga', 'cebu'];
    $ordered = $this->engine->apply($shown->state, 1, new OrderForecast($order));

    expect($ordered->events)->toEqual([new GameEvent('forecast_ordered', ['seat' => 1, 'cards' => $order])]);
    expect($ordered->state)->toEqual($shown->state->with(forecastSeat: null, infectionDeck: [...$order, 'busan', 'athens'], knownLayers: [1, 1, 1, 1, 1, 1]));

    $infected = ($this->goOn)($ordered->state->with(phase: Phase::InfectionCard, infectionCardsLeft: 2));

    expect($infected->events[0]->data['cityId'])->toBe('dakar')
        ->and(($this->goOn)($infected->state)->events[0]->data['cityId'])->toBe('tunis');
});

test('R12.5 when fewer than 6 infection cards are left, Forecast shows all of them', function () {
    $state = ($this->position)([['forecast']], infectionDeck: ['denver', 'riga', 'tunis']);

    $shown = $this->engine->apply($state, 0, new PlayEvent(Event::Forecast));

    expect($shown->events[1]->data['cards'])->toBe(['denver', 'riga', 'tunis'])
        ->and($this->engine->legalActions($shown->state, 0))->toHaveCount(6)
        ->and($this->engine->apply($shown->state, 0, new OrderForecast(['tunis', 'riga', 'denver']))->state->infectionDeck)->toBe(['tunis', 'riga', 'denver']);
});

test('R10.5 an order of a Forecast that the rules do not allow is refused', function (int $seat, array $cards) {
    $shown = $this->engine->apply(($this->position)([['forecast']]), 0, new PlayEvent(Event::Forecast))->state;

    MatchFixture::refuses($shown, $seat, new OrderForecast($cards));
})->with([
    'with a card missing' => [0, ['denver', 'riga', 'tunis', 'cebu', 'havana']],
    'with a card twice' => [0, ['denver', 'riga', 'tunis', 'cebu', 'havana', 'havana']],
    'with a card from deeper in the deck' => [0, ['denver', 'riga', 'tunis', 'cebu', 'havana', 'busan']],
    'by another player' => [1, ['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar']],
]);

test('R10.5 R13.1 while a Forecast waits, nothing else can be done, and an order without a Forecast is refused', function () {
    $state = ($this->position)([['forecast', 'one-quiet-night'], ['airlift']]);
    $order = new OrderForecast(['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar']);

    MatchFixture::refuses($state, 0, $order);

    $shown = $this->engine->apply($state, 0, new PlayEvent(Event::Forecast))->state;

    MatchFixture::refuses($shown, 0, new Pass, new GoOn, new PlayEvent(Event::OneQuietNight));
    MatchFixture::refuses($shown, 1, new PlayEvent(Event::Airlift, cityId: 'riga'));

    $ordered = $this->engine->apply($shown, 0, $order)->state;

    MatchFixture::refuses($ordered, 0, $order);
    expect($this->engine->legalActions($ordered, 0))->toContainEqual(new Pass);
});

test('R10.6 Government Grant places a station in any city without a card', function () {
    $state = ($this->position)([['riga'], ['government-grant']], stations: ['goteborg', 'accra']);

    $transition = $this->engine->apply($state, 1, new PlayEvent(Event::GovernmentGrant, cityId: 'riga'));

    // Every city but the two that have a station.
    expect(($this->playable)($state, 1))->toHaveCount(46)
        ->and($transition->events)->toEqual([
            new GameEvent('event_played', ['seat' => 1, 'event' => 'government-grant', 'leftMatch' => false]),
            new GameEvent('station_built', ['seat' => 1, 'cityId' => 'riga', 'movedFrom' => null, 'card' => null]),
        ]);
    expect($transition->state)->toEqual($state
        ->with(stations: ['goteborg', 'accra', 'riga'], playerDiscard: ['government-grant'])
        ->withSeat(1, cards: []));
    MatchFixture::refuses(
        $state,
        1,
        new PlayEvent(Event::GovernmentGrant, cityId: 'accra'),
        new PlayEvent(Event::GovernmentGrant, cityId: 'riga', movedFrom: 'accra'),
        new PlayEvent(Event::GovernmentGrant, cityId: 'atlantis'),
    );
});

test('R12.2 R10.6 with all 6 stations on the board, Government Grant moves one that the player chooses', function () {
    $state = ($this->position)([['government-grant']], stations: ['goteborg', 'perth', 'accra', 'hanoi', 'denver', 'cebu']);

    $transition = $this->engine->apply($state, 0, new PlayEvent(Event::GovernmentGrant, cityId: 'riga', movedFrom: 'accra'));

    expect(($this->playable)($state, 0))->toHaveCount(42 * 6)
        ->and($transition->events[1])->toEqual(new GameEvent('station_built', ['seat' => 0, 'cityId' => 'riga', 'movedFrom' => 'accra', 'card' => null]))
        ->and($transition->state->stations)->toBe(['goteborg', 'perth', 'hanoi', 'denver', 'cebu', 'riga']);
    MatchFixture::refuses(
        $state,
        0,
        new PlayEvent(Event::GovernmentGrant, cityId: 'riga'),
        new PlayEvent(Event::GovernmentGrant, cityId: 'riga', movedFrom: 'tunis'),
        new PlayEvent(Event::GovernmentGrant, cityId: 'cebu', movedFrom: 'accra'),
    );
});

test('R10.7 One Quiet Night skips the next infection step, and the turn passes on', function (Phase $phase, int $goOns) {
    $state = ($this->position)([1 => ['one-quiet-night']], phase: $phase, playerDeck: ['riga', 'accra', 'tunis'], isStationFlightUsed: true);

    $transition = $this->engine->apply($state, 1, new PlayEvent(Event::OneQuietNight));

    expect($transition->events)->toEqual([new GameEvent('event_played', ['seat' => 1, 'event' => 'one-quiet-night', 'leftMatch' => false])])
        ->and($transition->state->quietNights)->toBe(1);

    for ($goOn = 0; $goOn < $goOns; $goOn++) {
        $transition = ($this->goOn)($transition->state);
    }

    expect($transition->events)->toEqual([
        new GameEvent('spread_skipped', ['quietNights' => 0]),
        new GameEvent('turn_started', ['seat' => 1]),
    ])->and($transition->state->quietNights)->toBe(0)
        ->and($transition->state->infectionDeck)->toBe($state->infectionDeck)
        ->and($transition->state->pieces)->toBe([])
        ->and([$transition->state->phase, $transition->state->activeSeat, $transition->state->actionsLeft])->toBe([Phase::Actions, 1, 4])
        ->and($transition->state->isStationFlightUsed)->toBeFalse();
})->with([
    'played before the draw' => [Phase::Draw, 2],
    'played in the pause before the step' => [Phase::Spread, 1],
]);

test('R10.7 One Quiet Night that is played in the middle of the infection step skips the next one', function () {
    $started = ($this->goOn)(($this->position)([1 => ['one-quiet-night']], phase: Phase::Spread))->state;
    $played = $this->engine->apply(($this->goOn)($started)->state, 1, new PlayEvent(Event::OneQuietNight))->state;

    $ended = ($this->goOn)($played);

    expect(array_column($ended->events, 'type'))->toBe(['city_infected', 'turn_started'])
        ->and($ended->state->quietNights)->toBe(1)
        ->and($this->engine->apply($ended->state->with(phase: Phase::Spread), 1, new GoOn)->events[0]->type)->toBe('spread_skipped');
});

test('R10.7 One Quiet Night does not stop an epidemic', function () {
    $state = ($this->position)([['one-quiet-night']], phase: Phase::Draw, playerDeck: ['epidemic', 'riga']);

    $played = $this->engine->apply($state, 0, new PlayEvent(Event::OneQuietNight))->state;
    $infected = ($this->goOn)($played);

    expect(array_column($infected->events, 'type'))->toBe(['cards_drawn', 'rate_increased', 'city_infected'])
        ->and($infected->state->pieces)->toBe(['athens' => ['glass' => 3]])
        ->and($infected->state->quietNights)->toBe(1)
        ->and(($this->goOn)(($this->goOn)($infected->state)->state)->events[0]->type)->toBe('spread_skipped');
});

test('R12.6 a second One Quiet Night before the first has been used skips the time after that', function () {
    $state = ($this->position)([['one-quiet-night'], ['one-quiet-night']], phase: Phase::Spread);

    $first = $this->engine->apply($state, 0, new PlayEvent(Event::OneQuietNight))->state;
    $second = $this->engine->apply($first, 1, new PlayEvent(Event::OneQuietNight))->state;
    $skipped = ($this->goOn)($second);

    expect($skipped->events[0])->toEqual(new GameEvent('spread_skipped', ['quietNights' => 1]));

    $skippedAgain = $this->engine->apply($skipped->state->with(phase: Phase::Spread), 1, new GoOn);

    expect($skippedAgain->events[0])->toEqual(new GameEvent('spread_skipped', ['quietNights' => 0]))
        ->and($this->engine->apply($skippedAgain->state->with(phase: Phase::Spread), 2, new GoOn)->events[0]->type)->toBe('spread_started');
});

test('R6.3 a player over the hand limit plays an event instead of a discard', function () {
    $hand = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'riga', 'one-quiet-night'];
    $state = ($this->position)([1 => $hand]);

    expect($this->engine->legalActions($state, 1))->toEqual([new PlayEvent(Event::OneQuietNight), ...array_map(fn (string $card) => new Discard($card), $hand)])
        ->and($this->engine->legalActions($state, 0))->toBe([]);

    $played = $this->engine->apply($state, 1, new PlayEvent(Event::OneQuietNight))->state;

    expect($played->seats[1]->cards)->toHaveCount(7)
        ->and($this->engine->legalActions($played, 1))->toBe([])
        ->and($this->engine->legalActions($played, 0))->toContainEqual(new Pass);
});

test('R6.3 R10.4 a player over the hand limit asks for an Airlift, and must still discard or play after a no', function (bool $isYes) {
    $hand = ['havana', 'cebu', 'tunis', 'busan', 'dakar', 'hanoi', 'riga', 'airlift'];
    $state = ($this->position)([$hand, ['one-quiet-night']]);

    $asked = $this->engine->apply($state, 0, new PlayEvent(Event::Airlift, pawn: 1, cityId: 'riga'))->state;

    expect($this->engine->legalActions($asked, 0))->toBe([])
        ->and($this->engine->legalActions($asked, 1))->toEqual([new Answer(true), new Answer(false)]);

    $answered = $this->engine->apply($asked, 1, new Answer($isYes))->state;
    $legal = $this->engine->legalActions($answered, 0);

    expect(in_array(new Pass, $legal))->toBe($isYes)
        ->and(in_array(new Discard('airlift'), $legal))->toBe(! $isYes)
        ->and($answered->seats[0]->cards)->toHaveCount($isYes ? 7 : 8);
})->with(['after a yes' => true, 'after a no' => false]);

test('R12.7 the event on the role card is played in the same pauses as one in the hand, and leaves the match', function (PlayEvent $play, Phase $phase) {
    $state = ($this->position)([], phase: $phase, epidemicsLeft: 1, infectionCardsLeft: 1)->withSeat(1, storedEvent: $play->event);

    $transition = $this->engine->apply($state, 1, $play);

    expect($transition->events[0])->toEqual(new GameEvent('event_played', ['seat' => 1, 'event' => $play->event->value, 'leftMatch' => true]))
        ->and($transition->state->seats[1]->storedEvent)->toBeNull()
        ->and($transition->state->playerDiscard)->toBe([])
        ->and($transition->state->actionsLeft)->toBe(4);
})->with('events')->with('pauses');

test('R12.7 R10.8 between Infect and Intensify only Resilient Population is played from the role card', function () {
    $state = ($this->position)([], phase: Phase::Intensify);

    expect(($this->playable)($state->withSeat(1, storedEvent: Event::ResilientPopulation), 1))->toHaveCount(2)
        ->and(($this->playable)($state->withSeat(1, storedEvent: Event::Airlift), 1))->toBe([]);
});

test('R10.5 R12.5 an ordered Forecast makes a known layer of each card, and takes the cards off the layers that they were in', function (array $deck, array $before, array $after) {
    $state = ($this->position)([['forecast']], infectionDeck: $deck, knownLayers: $before);

    $shown = $this->engine->apply($state, 0, new PlayEvent(Event::Forecast))->state;
    $ordered = $this->engine->apply($shown, 0, new OrderForecast(array_reverse(array_slice($deck, 0, 6))))->state;

    expect($shown->knownLayers)->toBe($before)
        ->and($ordered->knownLayers)->toBe($after);
})->with([
    'that end in the middle of a layer' => [['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar', 'busan', 'athens'], [4, 3], [1, 1, 1, 1, 1, 1, 1]],
    'that are more than the layers hold' => [['denver', 'riga', 'tunis', 'cebu', 'havana', 'dakar', 'busan', 'athens'], [2], [1, 1, 1, 1, 1, 1]],
    'of a deck with fewer than six' => [['denver', 'riga', 'tunis'], [3], [1, 1, 1]],
]);

test('R10.8 R7.3 a card that Resilient Population takes before Intensify is in no known layer', function (array $discard, array $after) {
    $state = ($this->position)([['resilient-population']], phase: Phase::Intensify, infectionDiscard: $discard, knownLayers: [2]);

    $removed = $this->engine->apply($state, 0, new PlayEvent(Event::ResilientPopulation, cityId: 'hanoi'))->state;

    expect(($this->goOn)($removed)->state->knownLayers)->toBe($after);
})->with([
    'of three' => [['hanoi', 'luanda', 'perth'], [2, 2]],
    'the only one' => [['hanoi'], [2]],
]);
