<?php

use App\Enums\BotLevel;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\RunBots;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\EasyBot;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Testing\TestResponse;
use Random\Randomizer;
use Tests\Unit\Games\FourFevers\MatchFixture;

/**
 * @return array<mixed> Everything that is stored about a match.
 */
function storedFeverMatch(Game $game): array
{
    return [$game->fresh()->getAttributes(), $game->seats()->get()->toArray(), $game->events()->orderBy('sequence')->get()->toArray()];
}

/**
 * Turn the epidemics away and give the infection step cities that are far from each other, so that every pause is known.
 *
 * @return array<string, mixed>
 */
function quietDecks(): array
{
    return [
        'playerDeck' => ['cebu', 'perth', 'hanoi', 'busan', 'tunis', 'accra', 'dakar', 'luanda'],
        'infectionDeck' => ['havana', 'denver', 'salvador', 'manaus', 'houston', 'halifax'],
        'infectionDiscard' => [],
    ];
}

beforeEach(function () {
    // Seat 1 wants the card of the city where both stand, and has a piece to treat there.
    $this->matchWithAskingBot = fn (string ...$events): Game => $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['goteborg', ...$events]],
        [Role::OperationsExpert, 'goteborg', ['porto']],
    ], ...[...quietDecks(), 'pieces' => ['goteborg' => ['moss' => 1]], 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);

    $this->matchWithForecast = fn (string ...$deck): Game => $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', []],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'infectionDeck' => $deck, 'forecastSeat' => 0]);
});

it('plays a whole match as a guest or a player who is logged in', function (int $bots, bool $isGuest) {
    $isGuest ? $this->playAsGuest() : $this->actingAs(User::factory()->betaTester()->create(['handle' => 'Åsa']));
    $game = $this->startMatch($bots);
    $version = $game->version;
    $sequence = $game->events()->max('sequence');

    $this->playToTheEnd($game, function (TestResponse $response) use (&$version, &$sequence) {
        $events = $response->json('events');

        $response->assertJsonPath('version', ++$version);
        expect(array_column($events, 'sequence'))->toBe(range($sequence + 1, $sequence + count($events)))
            ->and($response->json('legalActions') === [])->toBe($response->json('status') === 'finished');
        $sequence += count($events);
    });

    $isWon = MatchState::of($game->refresh())->position->isWon();
    expect($game->events()->orderBy('sequence')->pluck('sequence')->all())->toBe(range(1, $sequence))
        ->and($game->seats()->pluck('placement')->all())->toBe(array_fill(0, $bots + 1, $isWon ? 1 : 2))
        ->and($game->seats()->whereNotNull('score')->count())->toBe(0);
})->with([
    'a guest with one bot' => [1, true],
    'a guest with three bots' => [3, true],
    'a player with two bots' => [2, false],
]);

it('stops before each step of a bot while the person holds an event that fits, and "go on" passes one', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'activeSeat' => 1]);
    $steps = [];

    do {
        $response = $this->choose($game, ['kind' => 'go_on'])->assertOk();
        $steps[] = array_column($response->json('events'), 'type');
        $isPersonsTurn = $response->json('activeSeat') === 0;

        if (! $isPersonsTurn) {
            expect($response->json('legalActions'))->toBe([
                ['kind' => 'play_event', 'event' => 'one-quiet-night', 'pawn' => null, 'cityId' => null, 'movedFrom' => null],
                ['kind' => 'go_on'],
            ]);
        }
    } while (! $isPersonsTurn);

    expect($steps)->toBe([['passed'], ['cards_drawn'], ['spread_started'], ['city_infected'], ['city_infected', 'turn_started']]);
});

it('stops again after the person has played one of two events', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night', 'forecast']],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'activeSeat' => 1]);

    $response = $this->choose($game, ['kind' => 'play_event', 'event' => 'one-quiet-night'])->assertOk();

    expect(array_column($response->json('events'), 'type'))->toBe(['event_played'])
        ->and(array_column($response->json('legalActions'), 'kind'))->toBe(['play_event', 'go_on'])
        ->and($response->json('quietNights'))->toBe(1);
});

it('does not stop in the turn of a bot when the person holds no event', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['riga']],
        [Role::OperationsExpert, 'goteborg', []],
        [Role::Dispatcher, 'goteborg', []],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1, 'stations' => ['goteborg']]);

    $response = $this->choose($game, ['kind' => 'go_on'])->assertOk()
        ->assertJsonPath('activeSeat', 0)
        ->assertJsonPath('phase', 'actions');

    expect(array_values(array_filter($response->json('events'), fn (array $event) => $event['type'] === 'turn_started')))
        ->toHaveCount(3)
        ->and(array_column(array_column($response->json('events'), 'data'), 'seat'))->toContain(1, 2);
});

it('lets the person play Resilient Population between Infect and Intensify in the turn of a bot', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night', 'resilient-population']],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[
        ...quietDecks(),
        'activeSeat' => 1,
        'phase' => Phase::Draw,
        'playerDeck' => ['epidemic', 'cebu', 'perth', 'hanoi'],
        'infectionDeck' => ['havana', 'denver', 'salvador', 'busan'],
        'infectionDiscard' => ['riga', 'porto'],
    ]);

    $drawn = $this->choose($game, ['kind' => 'go_on'])->assertOk()->assertJsonPath('phase', 'intensify');

    $resilient = fn (string $cityId): array => ['kind' => 'play_event', 'event' => 'resilient-population', 'pawn' => null, 'cityId' => $cityId, 'movedFrom' => null];
    expect($drawn->json('legalActions'))->toBe([$resilient('riga'), $resilient('porto'), $resilient('busan'), ['kind' => 'go_on']]);

    $played = $this->choose($game, $resilient('busan'))->assertOk()->assertJsonPath('phase', 'spread');

    $position = MatchState::of($game->refresh())->position;
    expect(array_column($played->json('events'), 'type'))->toBe(['event_played', 'infection_card_removed', 'infection_shuffled'])
        ->and($position->infectionDiscard)->toBe([])
        ->and($position->infectionDeck)->toEqualCanonicalizing(['riga', 'porto', 'havana', 'denver', 'salvador'])
        ->and(array_slice($position->infectionDeck, 2))->toBe(['havana', 'denver', 'salvador']);
});

it('does something else after a no to a trade, and does not ask again in that turn', function () {
    $game = ($this->matchWithAskingBot)();

    $asked = $this->choose($game, ['kind' => 'go_on'])->assertOk()
        ->assertJsonPath('question.type', 'share')
        ->assertJsonPath('question.askedSeat', 0)
        ->assertJsonPath('legalActions', [['kind' => 'answer', 'isYes' => true], ['kind' => 'answer', 'isYes' => false]]);
    $declined = $this->choose($game, ['kind' => 'answer', 'isYes' => false])->assertOk();

    expect(array_last($asked->json('events'))['type'])->toBe('share_asked')
        ->and(array_slice(array_column($declined->json('events'), 'type'), 0, 3))->toBe(['share_refused', 'fever_treated', 'pawn_moved'])
        ->and(array_column($declined->json('events'), 'type'))->not->toContain('share_asked');
});

it('remembers a no to a trade when the match stops before the next step of the bot', function () {
    $game = ($this->matchWithAskingBot)('one-quiet-night');
    $types = fn (array $values): array => array_column($this->choose($game, $values)->assertOk()->json('events'), 'type');

    expect($types(['kind' => 'go_on']))->toBe(['city_infected', 'turn_started'])
        ->and($types(['kind' => 'go_on']))->toBe(['share_asked'])
        ->and($types(['kind' => 'answer', 'isYes' => false]))->toBe(['share_refused'])
        ->and(MatchState::of($game->refresh())->declined)->toHaveCount(1)
        ->and($types(['kind' => 'go_on']))->toBe(['fever_treated'])
        ->and(MatchState::of($game->refresh())->declined)->toHaveCount(1)
        ->and($types(['kind' => 'go_on']))->toBe(['pawn_moved']);
});

it('lays the cards of a Forecast in the order that was sent', function (array $deck, int $shown) {
    $game = ($this->matchWithForecast)(...$deck);
    $order = array_reverse(array_slice($deck, 0, $shown));

    $this->getJson(route('four-fevers.matches.state.show', $game))
        ->assertJsonPath('forecast', array_slice($deck, 0, $shown))
        ->assertJsonPath('legalActions', [['kind' => 'order_forecast']]);
    $this->choose($game, ['kind' => 'order_forecast'], ['cards' => $order])->assertOk()
        ->assertJsonPath('forecast', null);

    expect(MatchState::of($game->refresh())->position->infectionDeck)->toBe([...$order, ...array_slice($deck, $shown)]);
})->with([
    'six of eight' => [['havana', 'denver', 'salvador', 'manaus', 'houston', 'halifax', 'riga', 'porto'], 6],
    'the three that are left' => [['havana', 'denver', 'salvador'], 3],
]);

it('answers 422 to cards that are not exactly those of the Forecast, and changes nothing', function (array $extra) {
    $game = ($this->matchWithForecast)('havana', 'denver', 'salvador', 'manaus', 'houston', 'halifax', 'riga', 'porto');
    $before = storedFeverMatch($game);

    $this->sendAction($game, 1, 0, $extra)->assertUnprocessable();

    expect(storedFeverMatch($game))->toBe($before);
})->with([
    'five of six' => [['cards' => ['havana', 'denver', 'salvador', 'manaus', 'houston']]],
    'a card that is not shown' => [['cards' => ['havana', 'denver', 'salvador', 'manaus', 'houston', 'riga']]],
    'a card twice' => [['cards' => ['havana', 'denver', 'salvador', 'manaus', 'houston', 'houston']]],
    'a list in a list' => [['cards' => [['havana'], 'denver', 'salvador', 'manaus', 'houston', 'halifax']]],
    'no list' => [['cards' => 'havana']],
    'no cards' => [[]],
]);

it('answers 422 to a place outside the list, and changes nothing', function (mixed $action) {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'activeSeat' => 1]);
    $before = storedFeverMatch($game);

    $this->sendAction($game, 1, $action)->assertUnprocessable()->assertJsonValidationErrors('action');

    expect(storedFeverMatch($game))->toBe($before);
})->with(['the first after the list' => 2, 'a negative number' => -1, 'text' => 'go_on', 'nothing' => null]);

it('answers 409 with the position now to another version, so a double "go on" passes one pause', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'activeSeat' => 1]);
    $goOn = 1;
    $this->sendAction($game, 1, $goOn)->assertOk()->assertJsonPath('phase', 'draw');
    $before = storedFeverMatch($game);

    foreach (['outdated' => 1, 'not reached' => 3] as $version) {
        $this->sendAction($game, $version, $goOn)
            ->assertConflict()
            ->assertJsonPath('version', 2)
            ->assertJsonPath('phase', 'draw')
            ->assertJsonPath('legalActions.1.kind', 'go_on');
    }

    expect(storedFeverMatch($game))->toBe($before);
});

it('keeps the match as it was when a bot fails in the middle of its turn', function () {
    Exceptions::fake();
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', []],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);
    $before = storedFeverMatch($game);
    $this->app->bind(EasyBot::class, fn () => new class implements Bot
    {
        private int $steps = 0;

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            return ++$this->steps < 3 ? array_last($legalActions) : throw new RuntimeException('The bot failed.');
        }
    });

    $this->sendAction($game, 1, 0)->assertInternalServerError();

    Exceptions::assertReported(fn (RuntimeException $exception) => $exception->getMessage() === 'The bot failed.');
    expect(storedFeverMatch($game))->toBe($before);
});

it('sends why a normal bot asks the person, also after a reload', function (Role $role, array $cardsOfPerson, string $type) {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'helsinki', $cardsOfPerson],
        [$role, 'helsinki', ['athens', 'dublin', 'porto', 'prague']],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);
    $game->seats[1]->update(['bot_level' => BotLevel::Normal]);

    $answer = $this->choose($game, ['kind' => 'go_on'])->assertOk();

    $asked = array_last($answer->json('events'));
    expect($asked['type'])->toBe($type)
        ->and($asked['data']['askedSeat'])->toBe(0)
        ->and($asked['data']['why'])->toEqualCanonicalizing(['kind' => 'cure', 'fever' => $type === 'share_asked' ? 'glass' : 'static'])
        ->and(array_last($this->getJson(route('four-fevers.matches.state.show', $game))->json('events')))->toBe($asked);
})->with([
    'for a card' => [Role::Medic, ['helsinki'], 'share_asked'],
    'to move the pawn' => [Role::Dispatcher, ['busan', 'cebu', 'hanoi', 'perth'], 'move_asked'],
]);

it('lets a hard bot do something else after a no, and it does not come back to ask again', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'riga', ['riga']],
        [Role::Medic, 'helsinki', ['athens', 'dublin', 'porto', 'prague']],
    ], ...[...quietDecks(), 'pieces' => ['krakow' => ['glass' => 3, 'moss' => 3]], 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);
    $game->seats[1]->update(['bot_level' => BotLevel::Hard]);
    $asked = $this->choose($game, ['kind' => 'go_on'])->assertOk()->json('events');
    expect(array_last($asked))->type->toBe('share_asked')->data->toMatchArray(['askedSeat' => 0, 'why' => ['kind' => 'cure', 'fever' => 'glass']]);

    $events = $this->choose($game, ['kind' => 'answer', 'isYes' => false])->assertOk()->json('events');

    expect(array_slice(array_column($events, 'type'), 0, 4))->toBe(['share_refused', 'pawn_moved', 'fever_treated', 'fever_treated'])
        ->and($events[1]['data']['to'])->toBe('krakow')
        ->and(array_column($events, 'type'))->not->toContain('share_asked');
});

it('saves the move of a hard bot with the reason for its whole plan', function () {
    $game = $this->playAsGuest()->startMatch();
    $position = MatchFixture::position([
        [Role::Scientist, 'guayaquil', []],
        [Role::ContingencyPlanner, 'riga', ['busan', 'cebu', 'hanoi', 'perth', 'sapporo']],
    ], activeSeat: 1, actionsLeft: 2, playerDiscard: ['one-quiet-night'], pieces: ['helsinki' => ['glass' => 3]]);

    app(SaveMatch::class)->handle($game, app(RunBots::class)->step(new MatchState($position), [1 => BotLevel::Hard]));

    // It fetches the event with its last action.
    expect($game->events()->orderByDesc('sequence')->first())->type->toBe('pawn_moved')
        ->public->toMatchArray(['to' => 'helsinki', 'why' => ['kind' => 'event']]);
});

it('sends no reason for what an easy bot does', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'riga', ['riga']],
        [Role::Medic, 'riga', ['athens', 'dublin', 'porto', 'prague']],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);

    $answer = $this->choose($game, ['kind' => 'go_on'])->assertOk();

    expect(array_last($answer->json('events')))->type->toBe('share_asked')->data->not->toHaveKey('why');
});

it('shows a bot neither the seed nor the order of the decks', function () {
    $bot = new class implements Bot
    {
        public ?GameState $seen = null;

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            $this->seen ??= $seen;

            return array_last($legalActions);
        }
    };
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', []],
        [Role::OperationsExpert, 'goteborg', []],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);
    $this->app->bind(EasyBot::class, fn () => $bot);

    $this->choose($game, ['kind' => 'go_on'])->assertOk();

    expect($bot->seen->seed)->toBe('')
        ->and($bot->seen->infectionDeck)->toBe(['denver', 'halifax', 'houston', 'manaus', 'salvador']);
});

// MySQL gives the keys of a stored object in an order of its own, so only there would the two lists differ.
it('treats the fever at its place in the last answer when the city got a second one in that request', function (string $fever, array $left) {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'riga', []],
    ], ...[
        ...quietDecks(),
        'activeSeat' => 1,
        'phase' => Phase::InfectionCard,
        'infectionCardsLeft' => 1,
        'pieces' => ['goteborg' => ['static' => 1]],
        'infectionDeck' => ['goteborg', 'denver'],
    ]);

    $answer = $this->choose($game, ['kind' => 'go_on'])->assertOk()->assertJsonPath('activeSeat', 0);
    $place = array_search(['kind' => 'treat', 'fever' => $fever], $answer->json('legalActions'), true);
    $treated = $this->sendAction($game, $answer->json('version'), $place)->assertOk();

    expect($treated->json('pieces.goteborg'))->toBe($left)
        ->and($treated->json('events.0.data.fever'))->toBe($fever);
})->with([
    'the first fever' => ['static', ['glass' => 1]],
    'the second fever' => ['glass', ['static' => 1]],
]);

it('sends the card that each way to move takes', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::OperationsExpert, 'goteborg', ['goteborg', 'riga']],
        [Role::Scientist, 'hanoi', []],
    ], stations: ['goteborg', 'hanoi']);
    $moves = collect($this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->json('legalActions'))->where('kind', 'move');
    $costs = fn (string $way): array => $moves->where('way', $way)->pluck('cost')->unique()->values()->all();

    expect($costs('drive-or-ferry'))->toBe([null])
        ->and($costs('shuttle-flight'))->toBe([null])
        ->and($costs('direct-flight'))->toBe(['riga'])
        ->and($costs('charter-flight'))->toBe(['goteborg'])
        ->and($costs('station-flight'))->toBe(['goteborg', 'riga']);
});

it('sends that a charter flight of another pawn takes the card of the city it leaves', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Dispatcher, 'goteborg', ['porto']],
        [Role::Scientist, 'porto', []],
    ]);
    $moves = collect($this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->json('legalActions'))->where('pawn', 1);

    expect($moves->where('way', 'charter-flight')->pluck('cost')->unique()->all())->toBe(['porto'])
        ->and($moves->where('way', 'to-pawn')->pluck('cost')->all())->toBe([null]);
});

it('sends how far the turn has come', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::OperationsExpert, 'goteborg', []],
        [Role::Scientist, 'riga', []],
    ], phase: Phase::InfectionCard, infectionCardsLeft: 3, epidemicsLeft: 1, isStationFlightUsed: true);

    $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()
        ->assertJsonPath('infectionCardsLeft', 3)
        ->assertJsonPath('epidemicsLeft', 1)
        ->assertJsonPath('isStationFlightUsed', true);
});

it('counts the turns that have begun, the first one included, and one that begins while the bots play', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Scientist, 'goteborg', []],
        [Role::OperationsExpert, 'riga', []],
    ], ...[...quietDecks(), 'phase' => Phase::InfectionCard, 'infectionCardsLeft' => 1]);
    $game->events()->delete(); // They are of the match that chance dealt, where a bot may have begun.
    $turns = fn (array $query = []): int => $this->getJson(route('four-fevers.matches.state.show', [$game, ...$query]))->assertOk()->json('turns');

    expect($turns())->toBe(1);

    // The bot, whose step the person cannot stop, and then the person.
    $match = $this->choose($game, ['kind' => 'go_on'])->assertOk()->json();
    $begun = count(array_keys(array_column($match['events'], 'type'), 'turn_started', true));

    expect($begun)->toBeGreaterThan(0)
        ->and($match['turns'])->toBe(1 + $begun)
        ->and($turns(['since' => $match['version']]))->toBe(1 + $begun);
});

it('asks the database no more for a match with more seats and turns', function () {
    $queries = function (int $bots, int $turns): int {
        $game = $this->playAsGuest()->startMatch($bots);
        $game->events()->delete(); // A bot may have begun the match.
        $game->events()->createMany(array_map(fn (int $turn) => [
            'sequence' => 100 + $turn, 'version' => 1, 'type' => 'turn_started', 'public' => ['seat' => 0], 'private' => [],
        ], range(1, $turns)));

        DB::enableQueryLog();
        DB::flushQueryLog();
        $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->assertJsonPath('turns', 1 + $turns);

        return count(DB::getQueryLog());
    };

    expect($queries(1, 1))->toBe($queries(3, 30));
});
