<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\EasyBot;
use App\Games\FourFevers\Bots\GivesReasons;
use App\Games\FourFevers\Bots\HardBot;
use App\Games\FourFevers\Bots\NormalBot;
use App\Games\FourFevers\Bots\Reason;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\Shuffler;
use App\Games\FourFevers\Simulation\PositionCheck;
use App\Games\FourFevers\Simulation\SimulatedMatch;
use App\Games\FourFevers\Simulation\SimulationReport;
use App\Games\FourFevers\Simulation\Simulator;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;
use Random\Randomizer;

function fourFeversMap(): CityMap
{
    return CityMap::fromFile(resource_path('games/four-fevers/map.json'));
}

/**
 * The real map with its first cities only, and Göteborg, so that the infection deck is small.
 */
function smallFeverMap(int $cities): CityMap
{
    $map = json_decode((string) file_get_contents(resource_path('games/four-fevers/map.json')), true);
    $ids = [...array_slice(array_values(array_diff(array_column($map['cities'], 'id'), ['goteborg'])), 0, $cities - 1), 'goteborg'];

    return CityMap::fromArray([
        'cities' => array_filter($map['cities'], fn (array $city) => in_array($city['id'], $ids, true)),
        'links' => array_filter($map['links'], fn (array $link) => array_diff([$link['from'], $link['to']], $ids) === []),
    ]);
}

/**
 * An easy bot that answers a question nobody asked, in matches with so many seats or in all.
 */
function cheatingFeverBot(?int $seats = null): Bot
{
    return new class($seats) implements Bot
    {
        public function __construct(private ?int $seats) {}

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            return $this->seats === null || $this->seats === count($seen->seats)
                ? new Answer(true)
                : new EasyBot(fourFeversMap())->choose($seen, $seat, $legalActions, $random, $refusingSeats);
        }
    };
}

/**
 * A bot that takes a random kind of legal action, and then one of that kind, and remembers the kinds.
 */
function wildFeverBot(): Bot
{
    return new class implements Bot
    {
        /** @var array<string, true> */
        public array $kinds = [];

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            $byKind = [];

            foreach ($legalActions as $action) {
                $byKind[match (true) {
                    $action instanceof Move => $action->kind->value.($action->pawn === null ? '' : ' of another'),
                    $action instanceof PlayEvent => $action->event->value,
                    default => $action::class,
                }][] = $action;
            }

            $kind = $random->pickArrayKeys($byKind, 1)[0];
            $this->kinds[$kind] = true;

            return $byKind[$kind][$random->getInt(0, count($byKind[$kind]) - 1)];
        }
    };
}

/**
 * The start of a match with two seats, where seat 0 can fetch events, has the turn and holds the cards.
 */
function startWithCards(string ...$cards): GameState
{
    $state = new Engine(fourFeversMap())->start(2, Difficulty::Standard, 'alpha')->state;

    foreach ($cards as $card) {
        $state = withoutCard($state, $card);
    }

    return $state->with(activeSeat: 0)
        ->withSeat(0, role: Role::ContingencyPlanner, cards: [...$state->seats[0]->cards, ...$cards])
        ->withSeat(1, role: Role::Scientist);
}

/**
 * The position without a player card, wherever it is.
 */
function withoutCard(GameState $state, string $card): GameState
{
    $state = $state->with(playerDeck: array_values(array_diff($state->playerDeck, [$card])));

    foreach ($state->seats as $seat => $holder) {
        $state = $state->withSeat($seat, cards: array_values(array_diff($holder->cards, [$card])));
    }

    return $state;
}

/**
 * The position with one infection card left in the deck, and the others discarded.
 */
function withLastInfectionCard(GameState $state, string $card): GameState
{
    return $state->with(
        infectionDeck: [$card],
        infectionDiscard: array_values(array_diff([...$state->infectionDeck, ...$state->infectionDiscard], [$card])),
    );
}

/**
 * Pieces of Glass in the first cities, three in each and the rest in the last.
 *
 * @return array<string, array<string, int>>
 */
function glassPieces(int $pieces): array
{
    $cities = array_slice(array_keys(fourFeversMap()->cities), 0, (int) ceil($pieces / 3));

    return array_combine($cities, array_map(fn (array $chunk) => ['glass' => count($chunk)], array_chunk(range(1, $pieces), 3)));
}

test('30 matches at each difficulty finish without a failure, with 2, 3 and 4 seats in turn', function (Difficulty $difficulty) {
    $report = new Simulator(fourFeversMap())->run(30, $difficulty, new EasyBot(fourFeversMap()), 'thirty');

    expect($report->failures)->toBe([])
        ->and(array_map(fn (SimulatedMatch $match) => count($match->roles), $report->matches))->toBe(array_merge(...array_fill(0, 10, [2, 3, 4])));

    foreach ($report->matches as $match) {
        expect($match->turns)->toBeGreaterThan(1)
            ->and($match->loss === null)->toBe($match->cures === 4);
    }
})->with(Difficulty::cases());

test('normal bots finish matches at each difficulty without a failure', function (Difficulty $difficulty) {
    $report = new Simulator(fourFeversMap())->run(3, $difficulty, new NormalBot(fourFeversMap()), 'normal');

    expect($report->failures)->toBe([])
        ->and($report->matches)->toHaveCount(3);
})->with(Difficulty::cases());

// The seed was chosen for a clear gap in few matches. The proof that normal is stronger is the full run in docs/simulation.md.
test('normal teams win more often than easy ones on the same shuffles', function () {
    $run = fn (Bot $bot): SimulationReport => new Simulator(fourFeversMap())->run(9, Difficulty::Introductory, $bot, '2');
    $rolesOf = fn (SimulationReport $report): array => array_column($report->matches, 'roles');

    $normal = $run(new NormalBot(fourFeversMap()));
    $easy = $run(new EasyBot(fourFeversMap()));

    expect($normal->failures)->toBe([])
        ->and($rolesOf($normal))->toBe($rolesOf($easy))
        ->and($normal->winRate())->toBeGreaterThan($easy->winRate())
        ->and($normal->curesPerMatch())->toBeGreaterThan($easy->curesPerMatch());
});

test('hard bots finish matches at each difficulty without a failure', function (Difficulty $difficulty) {
    $report = new Simulator(fourFeversMap())->run(3, $difficulty, new HardBot(fourFeversMap()), 'hard');

    expect($report->failures)->toBe([])
        ->and($report->matches)->toHaveCount(3);
})->with(Difficulty::cases());

// The seed was chosen for a clear gap in few matches. The proof that hard is stronger is the full run in docs/simulation.md.
test('hard teams win more often than normal ones on the same shuffles', function () {
    $run = fn (Bot $bot): SimulationReport => new Simulator(fourFeversMap())->run(9, Difficulty::Introductory, $bot, '5');
    $rolesOf = fn (SimulationReport $report): array => array_column($report->matches, 'roles');

    $hard = $run(new HardBot(fourFeversMap()));
    $normal = $run(new NormalBot(fourFeversMap()));

    expect($hard->failures)->toBe([])
        ->and($rolesOf($hard))->toBe($rolesOf($normal))
        ->and($hard->winRate())->toBeGreaterThan($normal->winRate());
});

test('every turn of a match is timed, the last one too, with its choices and reasons together', function () {
    // Each choice and each reason takes a moment, so that a turn with a missing part would be too short.
    $bot = new class implements Bot, GivesReasons
    {
        /** @var list<int> The calls in each turn. */
        public array $calls = [];

        private ?int $activeSeat = null;

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            if ($this->activeSeat !== $seen->activeSeat) {
                $this->calls[] = 0;
                $this->activeSeat = $seen->activeSeat;
            }

            return $this->took(array_last($legalActions));
        }

        public function reasonFor(GameState $seen, int $seat, Action $action): ?Reason
        {
            return $this->took(null);
        }

        private function took(?Action $result): ?Action
        {
            usleep(20);
            $this->calls[array_key_last($this->calls)]++;

            return $result;
        }
    };
    $seconds = [];

    $report = new Simulator(fourFeversMap(), onTurn: function (float $turn) use (&$seconds): void {
        $seconds[] = $turn;
    })->run(1, Difficulty::Standard, $bot, 'timed');

    expect($seconds)->toHaveCount($report->matches[0]->turns)->toHaveCount(count($bot->calls));

    foreach ($bot->calls as $turn => $calls) {
        expect($seconds[$turn])->toBeGreaterThanOrEqual($calls * 20 / 1e6);
    }
});

test('a turn is also timed in processor time, which counts what the bot works and not what it waits', function () {
    $bot = new class implements Bot
    {
        /** @var array{float, float} Seconds of processor time and of waiting. */
        public array $spent = [0.0, 0.0];

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            // It works until the processor has worked, so a busy computer changes nothing.
            [$startedAt, $worked] = [getrusage(), 0.0];

            while ($worked < 0.001) {
                $now = getrusage();
                $worked = $now['ru_utime.tv_sec'] - $startedAt['ru_utime.tv_sec'] + ($now['ru_utime.tv_usec'] - $startedAt['ru_utime.tv_usec']) / 1e6;
            }

            usleep(2000);
            $this->spent = [$this->spent[0] + $worked, $this->spent[1] + 0.002];

            return array_last($legalActions);
        }
    };
    [$byTheClock, $ofProcessor] = [0.0, 0.0];

    new Simulator(fourFeversMap(), onTurn: function (float $seconds, float $processorSeconds) use (&$byTheClock, &$ofProcessor): void {
        $byTheClock += $seconds;
        $ofProcessor += $processorSeconds;
    })->run(1, Difficulty::Heroic, $bot, 'processor');

    // The simulator adds system time to the user time that the bot reads, so it counts at least as much. Less the rounding of many small numbers.
    expect($ofProcessor)->toBeGreaterThan($bot->spent[0] - 1e-6)
        ->and($byTheClock - $ofProcessor)->toBeGreaterThan($bot->spent[1] * 0.9);
});

test('the same seed gives the same report, and another seed another one', function () {
    $run = fn (string $seed) => new Simulator(fourFeversMap())->run(3, Difficulty::Standard, new EasyBot(fourFeversMap()), $seed);

    expect($run('alpha'))->toEqual($run('alpha'))
        ->and($run('beta'))->not->toEqual($run('alpha'));
});

test('a bot never sees the seed of the match or the order of a deck', function () {
    $bot = new class implements Bot
    {
        public int $choices = 0;

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            expect($seen)->toEqual($seen->withoutSecrets());
            $this->choices++;

            return array_last($legalActions);
        }
    };

    $report = new Simulator(fourFeversMap())->run(3, Difficulty::Heroic, $bot, 'secret');

    expect($report->failures)->toBe([])
        ->and($bot->choices)->toBeGreaterThan(0);
});

test('the generator of a bot does not shuffle like the match', function () {
    $bot = new class implements Bot
    {
        /** @var list<int> */
        public array $order = [];

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            $this->order = $this->order ?: $random->shuffleArray(range(1, 50));

            return array_last($legalActions);
        }
    };

    new Simulator(fourFeversMap())->run(1, Difficulty::Standard, $bot, 'own');

    expect($bot->order)->toHaveCount(50);

    foreach (range(0, 99) as $number) {
        expect($bot->order)->not->toBe(Shuffler::shuffle(range(1, 50), 'own:1', $number));
    }
});

test('the turns of a match are those of the whole team', function () {
    // This bot passes at once, so it is asked for an action once in each turn.
    $bot = new class implements Bot
    {
        public int $turns = 0;

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            $this->turns += $seen->phase === Phase::Actions ? 1 : 0;

            return array_last($legalActions);
        }
    };

    $report = new Simulator(fourFeversMap())->run(1, Difficulty::Standard, $bot, 'turns');

    expect($bot->turns)->toBeGreaterThan(1)
        ->and($report->matches[0]->turns)->toBe($bot->turns);
});

test('60 matches with a bot that takes any kind of legal action keep to the rules', function () {
    $bot = wildFeverBot();

    foreach (Difficulty::cases() as $difficulty) {
        $report = new Simulator(fourFeversMap())->run(20, $difficulty, $bot, 'wild');

        expect($report->failures)->toBe([])
            ->and($report->matches)->toHaveCount(20);
    }

    // What the easy bot never does.
    expect(array_keys($bot->kinds))->toContain('direct-flight', 'charter-flight', 'station-flight', 'to-pawn', 'drive-or-ferry of another', FetchEvent::class);
});

test('a match with an illegal action is reported with its seed and left out, and the others go on', function () {
    $report = new Simulator(fourFeversMap())->run(3, Difficulty::Standard, cheatingFeverBot(seats: 3), 'cheat');

    expect(array_keys($report->failures))->toBe(['cheat:2'])
        ->and($report->failures['cheat:2'])->toContain('not legal')
        ->and(array_map(fn (SimulatedMatch $match) => count($match->roles), $report->matches))->toBe([2, 4]);
});

test('a match that passes the action limit is reported as stuck', function () {
    $report = new Simulator(fourFeversMap(), actionLimit: 5)->run(1, Difficulty::Standard, new EasyBot(fourFeversMap()), 'stuck');

    expect($report->matches)->toBe([])
        ->and($report->failures)->toBe(['stuck:1' => 'Stuck after 5 actions.']);
});

test('a broken position after a move is reported with the seed of its match', function () {
    // Nine of the eleven infection cards are turned at the start, and the last two in the first turn.
    $map = smallFeverMap(11);

    $report = new Simulator($map)->run(1, Difficulty::Introductory, new EasyBot($map), 'broken');

    expect($report->matches)->toBe([])
        ->and($report->failures)->toBe(['broken:1' => 'The infection deck has no card left.']);
});

test('a broken position at the start is reported before the bot is asked', function () {
    $report = new Simulator(smallFeverMap(9))->run(1, Difficulty::Introductory, cheatingFeverBot(), 'broken');

    expect($report->failures)->toBe(['broken:1' => 'The infection deck has no card left.']);
});

test('the position check refuses a broken position', function (Closure $break, string $message) {
    $start = new Engine(fourFeversMap())->start(2, Difficulty::Standard, 'alpha');
    $check = new PositionCheck(fourFeversMap());
    $check->follow($start);

    expect(fn () => $check->follow(new Transition($break($start->state))))->toThrow(RuntimeException::class, $message);
})->with([
    'a city card that vanishes' => [fn (GameState $state) => withoutCard($state, 'riga'), 'R2.2: player cards lost: riga'],
    'a city card in two places' => [fn (GameState $state) => withoutCard($state, 'riga')->with(playerDiscard: ['riga', 'riga']), 'R2.2: player cards too many: riga'],
    'an event that vanishes' => [fn (GameState $state) => withoutCard($state, 'forecast'), 'R2.2: player cards lost: forecast'],
    'an event in the hand and on a role card' => [fn (GameState $state) => withoutCard($state, 'forecast')->with(playerDiscard: ['forecast'])->withSeat(0, storedEvent: Event::Forecast), 'R2.2: player cards too many: forecast'],
    'an infection card that vanishes' => [fn (GameState $state) => $state->with(infectionDiscard: array_slice($state->infectionDiscard, 1)), 'R2.3: infection cards lost:'],
    'an infection card in two places' => [fn (GameState $state) => $state->with(infectionDiscard: [...$state->infectionDiscard, $state->infectionDeck[0]]), 'R2.3: infection cards too many:'],
    'more cards in the known layers than in the deck' => [fn (GameState $state) => $state->with(knownLayers: [40]), 'R7.3: 40 cards in the known layers of a deck of 39'],
    'a known layer that nothing put there' => [fn (GameState $state) => $state->with(knownLayers: [3]), 'R7.3: the known layers'],
    'an Epidemic card that vanishes' => [fn (GameState $state) => $state->with(playerDeck: array_values(array_diff($state->playerDeck, ['epidemic']))), 'R3.7'],
    'an Epidemic card that is not carried out' => [fn (GameState $state) => $state->with(epidemicsLeft: 1), 'R3.7'],
    'an epidemic without its card' => [fn (GameState $state) => $state->with(infectionStep: 2), 'R3.7'],
    'four pieces in a city' => [fn (GameState $state) => $state->with(pieces: ['riga' => ['glass' => 4]]), 'R8.3: riga has 4 pieces of glass'],
    'fewer than no pieces' => [fn (GameState $state) => $state->with(pieces: ['riga' => ['glass' => -1]]), 'R8.3: riga has -1 pieces of glass'],
    '25 pieces of a fever' => [fn (GameState $state) => $state->with(pieces: glassPieces(25)), 'R2.4: 25 pieces of glass'],
    'no station' => [fn (GameState $state) => $state->with(stations: []), 'R2.4: 0 research stations'],
    'seven stations' => [fn (GameState $state) => $state->with(stations: ['goteborg', 'riga', 'porto', 'tunis', 'accra', 'dakar', 'cebu']), 'R2.4: 7 research stations'],
    'two stations in a city' => [fn (GameState $state) => $state->with(stations: ['goteborg', 'riga', 'goteborg']), 'R5.5'],
    '8 outbreaks in a match that goes on' => [fn (GameState $state) => $state->with(outbreaks: 8), 'R1.3: 8 outbreaks'],
    '9 outbreaks' => [fn (GameState $state) => $state->with(outbreaks: 9, loss: Loss::Outbreaks), 'R1.3: 9 outbreaks'],
    'a cure found twice' => [fn (GameState $state) => $state->with(cured: [Fever::Moss, Fever::Moss]), 'R5.8'],
    'a win without all four cures' => [fn (GameState $state) => $state->with(cured: [Fever::Moss, Fever::Glass, Fever::Ember, Fever::Moss]), 'R1.2: the match counts as won'],
    'all four cures in a match that is not won' => [fn (GameState $state) => $state->with(cured: [...Fever::cases(), Fever::Moss]), 'R1.2: the match counts as not won'],
    'a win that is also a loss' => [fn (GameState $state) => $state->with(cured: Fever::cases(), loss: Loss::Pieces), 'R1.2'],
]);

test('the position check refuses known layers that do not hold the cards that were put there', function (Closure $break) {
    $engine = new Engine(fourFeversMap());
    $state = $engine->start(2, Difficulty::Standard, 'alpha')->state->with(phase: Phase::Intensify);
    $check = new PositionCheck(fourFeversMap());
    $check->follow(new Transition($state));

    $reshuffled = $engine->apply($state, $state->activeSeat, new GoOn);
    $turned = $engine->apply($reshuffled->state->with(phase: Phase::InfectionCard, infectionCardsLeft: 2), $state->activeSeat, new GoOn);

    // The layer has nine cards, and then eight.
    expect($turned->state->knownLayers)->toBe([8]);
    expect(fn () => (clone $check)->follow(new Transition($break($reshuffled->state), $reshuffled->events)))->toThrow(RuntimeException::class, 'R7.3: the known layers');

    $check->follow($reshuffled);
    expect(fn () => (clone $check)->follow(new Transition($break($turned->state), $turned->events)))->toThrow(RuntimeException::class, 'R7.3: the known layers');

    $check->follow($turned);
})->with([
    'forgotten' => [fn (GameState $state) => $state->with(knownLayers: [])],
    'one card too few' => [fn (GameState $state) => $state->with(knownLayers: [$state->knownLayers[0] - 1])],
    'split in two' => [fn (GameState $state) => $state->with(knownLayers: [1, $state->knownLayers[0] - 1])],
    'the deck upside down' => [fn (GameState $state) => $state->with(infectionDeck: array_reverse($state->infectionDeck))],
]);

test('the position check accepts a position at the limits', function (Closure $change) {
    $start = new Engine(fourFeversMap())->start(2, Difficulty::Standard, 'alpha');
    $check = new PositionCheck(fourFeversMap());

    expect(fn () => $check->follow(new Transition($change($start->state))))->not->toThrow(RuntimeException::class);
})->with([
    '24 pieces of a fever, three in each city' => [fn (GameState $state) => $state->with(pieces: glassPieces(24))],
    'six stations' => [fn (GameState $state) => $state->with(stations: ['goteborg', 'riga', 'porto', 'tunis', 'accra', 'dakar'])],
    '8 outbreaks in a lost match' => [fn (GameState $state) => $state->with(outbreaks: 8, loss: Loss::Outbreaks)],
    'a win' => [fn (GameState $state) => $state->with(cured: Fever::cases())],
]);

test('the position check refuses an empty infection deck just before a reshuffle and at the end of a match', function (array $changes, Phase|Loss $expected) {
    $state = withLastInfectionCard(startWithCards(), 'riga')->with(...$changes);

    if ($state->phase === Phase::Draw) {
        // The Epidemic card is drawn now, and the deck is as large as before.
        $deck = $state->playerDeck;
        unset($deck[array_search('epidemic', $deck, true)]);
        $state = $state->with(playerDeck: ['epidemic', ...$deck]);
    }

    $check = new PositionCheck(fourFeversMap());
    $check->follow(new Transition($state));
    $transition = new Engine(fourFeversMap())->apply($state, 0, new GoOn);

    expect([$transition->state->phase, $transition->state->loss])->toContain($expected)
        ->and(fn () => $check->follow($transition))->toThrow(RuntimeException::class, 'The infection deck has no card left.');
})->with([
    'before a reshuffle' => [['phase' => Phase::Draw, 'pieces' => []], Phase::Intensify],
    'at the end' => [['phase' => Phase::InfectionCard, 'infectionCardsLeft' => 2, 'outbreaks' => 7, 'pieces' => ['riga' => array_fill_keys(array_column(Fever::cases(), 'value'), 3)]], Loss::Outbreaks],
]);

test('the position check accepts that Resilient Population is played twice, the second time from the role card', function () {
    $engine = new Engine(fourFeversMap());
    $state = startWithCards('resilient-population');
    $check = new PositionCheck(fourFeversMap());
    $check->follow(new Transition($state));

    [$first, $second] = $state->infectionDiscard;

    foreach ([
        new PlayEvent(Event::ResilientPopulation, cityId: $first),
        new FetchEvent(Event::ResilientPopulation),
        new PlayEvent(Event::ResilientPopulation, cityId: $second),
    ] as $action) {
        $transition = $engine->apply($state, 0, $action);
        $state = $transition->state;
        $check->follow($transition);
    }

    expect($state->infectionDiscard)->not->toContain($first, $second)
        ->and($state->playerDiscard)->toBe([]);

    // What has left does not come back.
    expect(fn () => $check->follow(new Transition($state->with(playerDiscard: ['resilient-population']))))->toThrow(RuntimeException::class, 'R2.2')
        ->and(fn () => $check->follow(new Transition($state->with(infectionDiscard: [...$state->infectionDiscard, $first]))))->toThrow(RuntimeException::class, 'R2.3');
});

test('the report measures wins, losses, turns and cures', function () {
    $report = new SimulationReport([
        new SimulatedMatch([Role::Medic, Role::Scientist], null, 20, 4),
        new SimulatedMatch([Role::Medic, Role::Researcher], Loss::Outbreaks, 10, 1),
        new SimulatedMatch([Role::Medic, Role::Dispatcher, Role::Scientist], Loss::Outbreaks, 11, 0),
        new SimulatedMatch([Role::Dispatcher, Role::Researcher, Role::Scientist, Role::Medic], Loss::Pieces, 13, 1),
        new SimulatedMatch([Role::Researcher, Role::Scientist], Loss::PlayerCards, 26, 2),
    ], ['a:6' => 'Stuck.']);

    expect($report->winRate())->toBe(20.0)
        ->and($report->lossRate(Loss::Outbreaks))->toBe(40.0)
        ->and($report->lossRate(Loss::Pieces))->toBe(20.0)
        ->and($report->lossRate(Loss::PlayerCards))->toBe(20.0)
        ->and($report->turnsPerMatch())->toBe(16.0)
        ->and($report->curesPerMatch())->toBe(1.6);

    expect($report->withSeats(2)->matches)->toHaveCount(3)
        ->and(round($report->withSeats(2)->winRate(), 1))->toBe(33.3)
        ->and($report->withSeats(3)->winRate())->toBe(0.0)
        ->and($report->withRole(Role::Medic)->matches)->toHaveCount(4)
        ->and($report->withRole(Role::Medic)->winRate())->toBe(25.0)
        ->and($report->withRole(Role::Researcher)->winRate())->toBe(0.0);
});

test('every measure is 0 without matches', function () {
    $report = new SimulationReport([]);

    expect([
        $report->winRate(),
        $report->lossRate(Loss::Outbreaks),
        $report->turnsPerMatch(),
        $report->curesPerMatch(),
        $report->withSeats(2)->winRate(),
        $report->withRole(Role::Medic)->winRate(),
    ])->toBe([0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
});

test('the command prints a column for each difficulty and exits 0', function () {
    $command = $this->artisan('four-fevers:simulate', ['--matches' => 3, '--seed' => 1]);

    foreach (['4 Epidemic cards', '5 Epidemic cards', '6 Epidemic cards', 'Win rate', 'Win rate, 4 seats', 'Lost to outbreaks', 'Lost to missing pieces', 'Lost to too few player cards', 'Turns per match', 'Cures per match', 'Win rate with Quarantine Specialist'] as $text) {
        $command->expectsOutputToContain($text);
    }

    $command->assertExitCode(Command::SUCCESS);
});

test('the command prints the measures of the matches that the same seed plays at each difficulty', function () {
    $reports = array_map(
        fn (Difficulty $difficulty) => new Simulator(fourFeversMap())->run(12, $difficulty, new EasyBot(fourFeversMap()), '5'),
        Difficulty::cases(),
    );
    $share = fn (float $rate, SimulationReport $report) => number_format($rate, 1).'% of '.count($report->matches);
    $measures = [
        'Win rate' => fn (SimulationReport $report) => $share($report->winRate(), $report),
        'Win rate, 2 seats' => fn (SimulationReport $report) => $share($report->withSeats(2)->winRate(), $report->withSeats(2)),
        'Win rate, 3 seats' => fn (SimulationReport $report) => $share($report->withSeats(3)->winRate(), $report->withSeats(3)),
        'Win rate, 4 seats' => fn (SimulationReport $report) => $share($report->withSeats(4)->winRate(), $report->withSeats(4)),
        'Lost to outbreaks' => fn (SimulationReport $report) => $share($report->lossRate(Loss::Outbreaks), $report),
        'Lost to missing pieces' => fn (SimulationReport $report) => $share($report->lossRate(Loss::Pieces), $report),
        'Lost to too few player cards' => fn (SimulationReport $report) => $share($report->lossRate(Loss::PlayerCards), $report),
        'Turns per match' => fn (SimulationReport $report) => number_format($report->turnsPerMatch(), 1),
        'Cures per match' => fn (SimulationReport $report) => number_format($report->curesPerMatch(), 2),
    ];

    foreach (Role::cases() as $role) {
        $measures['Win rate with '.Str::headline($role->value)] = fn (SimulationReport $report) => $share($report->withRole($role)->winRate(), $report->withRole($role));
    }

    $exitCode = Artisan::call('four-fevers:simulate', ['--matches' => 12, '--seed' => 5]);
    $printed = [];

    foreach (explode("\n", Artisan::output()) as $line) {
        if (str_starts_with($line, '|')) {
            $cells = array_map(trim(...), explode('|', trim($line, "| \r")));
            $printed[$cells[0]] = array_slice($cells, 1);
        }
    }

    unset($printed['Measure']);

    expect($exitCode)->toBe(Command::SUCCESS)
        ->and($printed)->toBe(array_map(fn (Closure $measure) => array_map($measure, $reports), $measures));
});

test('the command plays the level that is asked for, and prints it with the longest turn', function (array $options, string $level) {
    $this->artisan('four-fevers:simulate', ['--matches' => 1, '--seed' => 1, ...$options])
        ->expectsOutputToContain("1 matches with {$level} bots at each difficulty.")
        ->expectsOutputToContain('s of processor time.')
        ->assertExitCode(Command::SUCCESS);
})->with([
    'easy when none is given' => [[], 'easy'],
    'normal' => [['--level' => 'normal'], 'normal'],
    'hard' => [['--level' => 'hard'], 'hard'],
]);

test('the command exits 2 for a level that the game has no bot for', function (?string $level) {
    $this->artisan('four-fevers:simulate', ['--matches' => 1, '--level' => $level])
        ->expectsOutputToContain('The level must be one of: easy, normal, hard.')
        ->assertExitCode(Command::INVALID);
})->with(['nightmare', null]);

test('the command refuses a seed without a value', function () {
    $this->artisan('four-fevers:simulate', ['--matches' => 1, '--seed' => null])
        ->expectsOutputToContain('The seed needs a value.')
        ->assertExitCode(Command::INVALID);
});

test('the command exits 1 and prints the seed of a match that failed', function () {
    $this->app->bind(EasyBot::class, fn () => cheatingFeverBot());

    $this->artisan('four-fevers:simulate', ['--matches' => 2, '--seed' => 7])
        ->expectsOutputToContain('Match 7:2 with 6 Epidemic cards failed.')
        ->assertExitCode(Command::FAILURE);
});

test('the command refuses a number of matches that is not a positive whole number', function (string $matches) {
    $this->artisan('four-fevers:simulate', ['--matches' => $matches])
        ->expectsOutputToContain('positive whole number')
        ->assertExitCode(Command::INVALID);
})->with(['0', '-4', 'many', '4abc', '4.9']);
