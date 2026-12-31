<?php

use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\RunBots;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Bots\Bot;
use App\Games\FourFevers\Bots\EasyBot;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\State\Question;
use App\Models\Game;
use Random\Engine\Mt19937;
use Random\Randomizer;
use Tests\Unit\Games\FourFevers\MatchFixture;

const TAKE_BACK = ['kind' => 'take_back'];

const DRIVE = ['kind' => 'move', 'way' => 'drive-or-ferry'];

/**
 * @return array<string, mixed> The whole position as it is stored, with the seed and the decks.
 */
function storedPosition(Game $game): array
{
    return MatchState::of($game->refresh())->position->toArray();
}

/**
 * @param  array<string, mixed>  $answer
 * @return list<string>
 */
function takenTypes(array $answer): array
{
    return array_column($answer['taken'], 'type');
}

beforeEach(function () {
    $this->play = fn (Game $game, array $values, array $extra = []): array => $this->choose($game, $values, $extra)->assertOk()->json();
    $this->alone = fn (array $cards = [], mixed ...$changes): Game => $this->playAsGuest()->matchAt([
        [Role::Medic, 'goteborg', $cards],
        [Role::Scientist, 'riga', []],
    ], ...$changes);
});

it('puts everything back as it was before the action', function (array $seats, array $changes, array $action, array $events) {
    $game = $this->playAsGuest()->matchAt($seats, ...$changes);
    $before = storedPosition($game);

    $played = ($this->play)($game, $action);
    expect(array_column($played['events'], 'type'))->toBe($events)
        ->and(array_last($played['legalActions']))->toBe(TAKE_BACK)
        ->and(storedPosition($game))->not->toBe($before);

    $back = ($this->play)($game, TAKE_BACK);
    expect(storedPosition($game))->toBe($before)
        ->and(array_column($back['events'], 'data', 'type'))->toBe(['action_taken_back' => ['seat' => 0]])
        ->and($back['taken'])->toBe([])
        ->and($back['legalActions'])->not->toContain(TAKE_BACK);
})->with([
    'a drive' => [[[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]], [], [...DRIVE, 'cityId' => 'helsinki'], ['pawn_moved']],
    'a drive of the Medic, who clears a city' => [
        [[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]],
        ['cured' => [Fever::Moss], 'pieces' => ['helsinki' => ['moss' => 2], 'riga' => ['moss' => 1]]],
        [...DRIVE, 'cityId' => 'helsinki'],
        ['pawn_moved', 'medic_cleared'],
    ],
    'a direct flight' => [[[Role::Medic, 'goteborg', ['cebu']], [Role::Scientist, 'riga', []]], [], ['kind' => 'move', 'way' => 'direct-flight'], ['pawn_moved']],
    'a charter flight' => [[[Role::Medic, 'goteborg', ['goteborg']], [Role::Scientist, 'riga', []]], [], ['kind' => 'move', 'way' => 'charter-flight', 'cityId' => 'cebu'], ['pawn_moved']],
    'a shuttle flight' => [[[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]], ['stations' => ['goteborg', 'hanoi']], ['kind' => 'move', 'way' => 'shuttle-flight'], ['pawn_moved']],
    'the station flight, which can be used again' => [[[Role::OperationsExpert, 'goteborg', ['cebu']], [Role::Scientist, 'riga', []]], [], ['kind' => 'move', 'way' => 'station-flight', 'cityId' => 'riga'], ['pawn_moved']],
    'a move of the pawn of a bot' => [[[Role::Dispatcher, 'goteborg', []], [Role::Scientist, 'riga', []]], [], ['kind' => 'move', 'way' => 'to-pawn', 'pawn' => 1], ['move_asked', 'pawn_moved_by_other']],
    'a station' => [[[Role::Medic, 'riga', ['cebu', 'riga']], [Role::Scientist, 'riga', []]], [], ['kind' => 'build_station'], ['station_built']],
    'a station that moves' => [
        [[Role::OperationsExpert, 'riga', []], [Role::Scientist, 'riga', []]],
        ['stations' => ['goteborg', 'hanoi', 'tunis', 'havana', 'perth', 'nairobi']],
        ['kind' => 'build_station', 'movedFrom' => 'tunis'],
        ['station_built'],
    ],
    'a treatment' => [[[Role::Scientist, 'goteborg', []], [Role::Medic, 'riga', []]], ['pieces' => ['goteborg' => ['glass' => 1, 'moss' => 3]]], ['kind' => 'treat', 'fever' => 'glass'], ['fever_treated']],
    'a card to a bot' => [[[Role::Medic, 'riga', ['cebu', 'riga']], [Role::Scientist, 'riga', ['porto']]], [], ['kind' => 'share_knowledge', 'receiver' => 1], ['share_asked', 'card_shared']],
    'a card to a bot that discards one' => [
        [[Role::Medic, 'riga', ['cebu', 'riga']], [Role::Scientist, 'riga', ['porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana', 'denver']]],
        [],
        ['kind' => 'share_knowledge', 'receiver' => 1],
        ['share_asked', 'card_shared', 'card_discarded'],
    ],
    'a card from a bot' => [[[Role::Medic, 'riga', ['cebu']], [Role::Scientist, 'riga', ['porto', 'riga']]], [], ['kind' => 'share_knowledge', 'receiver' => 0], ['share_asked', 'card_shared']],
    'a cure, and the city that the Medic clears' => [
        [[Role::Scientist, 'goteborg', ['cebu', 'riga', 'porto', 'athens', 'dublin']], [Role::Medic, 'riga', []]],
        ['pieces' => ['riga' => ['glass' => 2], 'porto' => ['glass' => 1]]],
        ['kind' => 'find_cure', 'fever' => 'glass'],
        ['cure_found', 'medic_cleared'],
    ],
    'an event for the role card' => [[[Role::ContingencyPlanner, 'goteborg', []], [Role::Medic, 'riga', []]], ['playerDiscard' => ['cebu', 'airlift', 'riga']], ['kind' => 'fetch_event'], ['event_stored']],
    'the end of the actions' => [[[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]], ['actionsLeft' => 3], ['kind' => 'pass'], ['passed']],
]);

it('goes back one action at a time to the start of the turn, and deletes no event', function () {
    $game = ($this->alone)(['cebu', 'riga'], pieces: ['goteborg' => ['glass' => 1]]);
    $before = [];

    foreach ([['kind' => 'treat'], [...DRIVE, 'cityId' => 'helsinki'], [...DRIVE, 'cityId' => 'goteborg'], ['kind' => 'move', 'way' => 'direct-flight', 'cityId' => 'cebu']] as $action) {
        $before[] = storedPosition($game);
        $answer = ($this->play)($game, $action);
    }

    expect($answer['phase'])->toBe('draw')
        ->and(takenTypes($answer))->toBe(['fever_treated', 'pawn_moved', 'pawn_moved', 'pawn_moved']);

    foreach (array_reverse($before, true) as $left => $position) {
        $answer = ($this->play)($game, TAKE_BACK);

        expect(storedPosition($game))->toBe($position)
            ->and($answer['taken'])->toHaveCount($left);
    }

    expect($answer['legalActions'])->not->toContain(TAKE_BACK)
        ->and($game->events()->orderBy('sequence')->pluck('sequence')->all())->toBe(range(1, 8));
});

it('takes back a shared card also before and after the discard that it caused', function (bool $hasDiscarded) {
    $game = $this->playAsGuest()->matchAt([
        [Role::Medic, 'riga', ['porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana', 'denver']],
        [Role::Scientist, 'riga', ['riga']],
    ], actionsLeft: 1);
    $before = storedPosition($game);
    $answer = ($this->play)($game, ['kind' => 'share_knowledge']);

    if ($hasDiscarded) {
        $answer = ($this->play)($game, ['kind' => 'discard', 'card' => 'porto']);
    }

    expect($answer['legalActions'])->toContain(TAKE_BACK)
        ->and(takenTypes($answer))->toBe(['card_shared']);

    ($this->play)($game, TAKE_BACK);

    expect(storedPosition($game))->toBe($before);
})->with(['before' => false, 'after' => true]);

it('takes back nothing from before an event card, but what is done after it', function (string $event, array $values) {
    $game = ($this->alone)([$event], infectionDiscard: ['denver', 'tunis']);
    ($this->play)($game, DRIVE);

    $played = ($this->play)($game, ['kind' => 'play_event', 'event' => $event, ...$values]);
    expect($played['legalActions'])->not->toContain(TAKE_BACK);

    if ($event === 'forecast') {
        $ordered = ($this->play)($game, ['kind' => 'order_forecast'], ['cards' => array_reverse($played['forecast'])]);
        expect($ordered['legalActions'])->not->toContain(TAKE_BACK);
    }

    $afterEvent = storedPosition($game);
    expect(($this->play)($game, DRIVE)['legalActions'])->toContain(TAKE_BACK);
    $back = ($this->play)($game, TAKE_BACK);

    expect(storedPosition($game))->toBe($afterEvent)
        ->and($back['legalActions'])->not->toContain(TAKE_BACK)
        ->and(takenTypes($back))->toBe(['pawn_moved']);
})->with([
    ['airlift', ['pawn' => null, 'cityId' => 'cebu']],
    ['forecast', []],
    ['government-grant', ['cityId' => 'porto']],
    ['one-quiet-night', []],
    ['resilient-population', ['cityId' => 'denver']],
]);

it('takes back nothing after a shared card that made a bot play an event', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Medic, 'goteborg', ['riga']],
        [Role::Scientist, 'riga', ['resilient-population', 'porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana']],
    ], infectionDiscard: ['denver']);
    ($this->play)($game, [...DRIVE, 'cityId' => 'helsinki']);
    ($this->play)($game, [...DRIVE, 'cityId' => 'riga']);

    $shared = ($this->play)($game, ['kind' => 'share_knowledge']);

    expect(array_column($shared['events'], 'type'))->toBe(['share_asked', 'card_shared', 'event_played', 'infection_card_removed'])
        ->and($shared['legalActions'])->not->toContain(TAKE_BACK)
        ->and(takenTypes($shared))->toBe(['pawn_moved', 'pawn_moved', 'card_shared']);
});

it('takes back nothing after the draw', function () {
    $game = ($this->alone)([], playerDeck: ['cebu', 'perth', 'hanoi']);
    ($this->play)($game, DRIVE);
    expect(($this->play)($game, ['kind' => 'pass'])['legalActions'])->toBe([['kind' => 'go_on'], TAKE_BACK]);

    $drawn = ($this->play)($game, ['kind' => 'go_on']);

    expect($drawn['legalActions'])->toBe([['kind' => 'go_on']])
        ->and(takenTypes($drawn))->toBe(['pawn_moved'])
        ->and($game->refresh()->state['earlier'])->toBe([]);
});

it('takes back nothing after the fourth cure', function () {
    $game = ($this->alone)(['riga', 'porto', 'athens', 'dublin', 'prague'], cured: [Fever::Moss, Fever::Static, Fever::Ember]);

    $won = ($this->play)($game, ['kind' => 'find_cure']);

    expect($won['legalActions'])->toBe([])
        ->and($game->refresh()->status)->toBe(GameStatus::Finished)
        ->and($game->state['earlier'])->toBe([]);
});

it('lists what a bot has done when its turn stops for the person, who cannot take it back', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Medic, 'riga', ['one-quiet-night']],
        [Role::Scientist, 'goteborg', []],
    ], activeSeat: 1, pieces: ['goteborg' => ['moss' => 2]]);

    $answer = ($this->play)($game, ['kind' => 'go_on']);

    expect(takenTypes($answer))->toBe(['fever_treated'])
        ->and($answer['taken'])->toBe($answer['events'])
        ->and($answer['legalActions'])->not->toContain(TAKE_BACK)
        ->and($game->refresh()->state['earlier'])->toBe([]);
});

it('never takes the match back to the turn of a bot, also after a yes and a discard in it', function () {
    $game = $this->playAsGuest()->matchAt(
        [
            [Role::Medic, 'goteborg', ['porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana', 'denver']],
            [Role::Scientist, 'goteborg', ['goteborg']],
        ],
        activeSeat: 1,
        question: new Question(1, 0, new ShareKnowledge('goteborg', 1, 0)),
        playerDeck: ['cebu', 'busan', 'accra', 'luanda'],
        infectionDeck: ['salvador', 'manaus', 'houston', 'halifax'],
        infectionDiscard: [],
    );

    $answered = ($this->play)($game, ['kind' => 'answer', 'isYes' => true]);
    expect(array_unique(array_column($answered['legalActions'], 'kind')))->toBe(['discard']);
    $ownTurn = ($this->play)($game, ['kind' => 'discard', 'card' => 'porto']);

    expect($ownTurn['activeSeat'])->toBe(0)
        ->and($ownTurn['phase'])->toBe('actions')
        ->and($ownTurn['taken'])->toBe([])
        ->and($ownTurn['legalActions'])->not->toContain(TAKE_BACK);
});

it('takes back one action when the button is pressed twice, and answers 409 to the second', function () {
    $game = ($this->alone)();
    ($this->play)($game, DRIVE);
    $answer = ($this->play)($game, DRIVE);
    $place = array_search(TAKE_BACK, $answer['legalActions'], true);

    $this->sendAction($game, $answer['version'], $place)->assertOk();
    $this->sendAction($game, $answer['version'], $place)->assertConflict()
        ->assertJsonPath('version', $answer['version'] + 1)
        ->assertJsonCount(1, 'taken');
});

it('answers 422 to taking back when nothing is left, and 404 to a stranger, and changes nothing', function () {
    $game = ($this->alone)();
    ($this->play)($game, DRIVE);
    $back = ($this->play)($game, TAKE_BACK);
    $unchanged = fn (): array => $game->refresh()->only('version', 'state');
    $before = $unchanged();

    $this->sendAction($game, $back['version'], count($back['legalActions']))->assertUnprocessable()->assertJsonValidationErrors('action');
    expect($unchanged())->toBe($before);

    ($this->play)($game, DRIVE);
    $before = $unchanged();
    $this->playAsGuest('a stranger')->assertHasNoMatch($game);

    expect($unchanged())->toBe($before);
});

it('leaves the list as it was when the turn is stopped early, and when that is taken back', function (int $actions) {
    $game = ($this->alone)();
    $taken = [];

    for ($action = 0; $action < $actions; $action++) {
        $taken = ($this->play)($game, DRIVE)['taken'];
    }

    $stopped = ($this->play)($game, ['kind' => 'pass']);
    $back = ($this->play)($game, TAKE_BACK);

    expect($taken)->toHaveCount($actions)
        ->and($stopped['taken'])->toBe($taken)
        ->and($stopped['actionsLeft'])->toBe(0)
        ->and($back['taken'])->toBe($taken)
        ->and($back['actionsLeft'])->toBe(4 - $actions);
})->with(['after no action' => 0, 'after one' => 1]);

it('lists an action as its event, and no event card', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Dispatcher, 'goteborg', ['airlift', 'government-grant', 'one-quiet-night', 'cebu']],
        [Role::Scientist, 'riga', []],
    ]);

    expect(($this->play)($game, ['kind' => 'play_event', 'event' => 'airlift', 'pawn' => 1])['taken'])->toBe([])
        ->and(($this->play)($game, ['kind' => 'play_event', 'event' => 'government-grant'])['taken'])->toBe([]);

    $flown = ($this->play)($game, ['kind' => 'move', 'way' => 'direct-flight', 'pawn' => null]);
    expect($flown['taken'])->toBe($flown['events'])->toHaveCount(1);
});

it('lists a station that was built with an action right after an event card', function () {
    $game = $this->playAsGuest()->matchAt([
        [Role::Medic, 'riga', ['one-quiet-night', 'riga']],
        [Role::Scientist, 'riga', []],
    ]);
    ($this->play)($game, ['kind' => 'play_event', 'event' => 'one-quiet-night']);

    expect(takenTypes(($this->play)($game, ['kind' => 'build_station'])))->toBe(['station_built']);
});

it('sends neither the earlier positions nor the seed or a deck', function () {
    $game = ($this->alone)();
    ($this->play)($game, DRIVE);
    $answer = ($this->play)($game, DRIVE);
    $names = [];
    array_walk_recursive($answer, function (mixed $value, int|string $name) use (&$names) {
        $names[] = $name;
    });

    expect($game->refresh()->state['earlier'])->toHaveCount(2)
        ->and($answer)->not->toHaveKey('earlier')
        ->and(array_intersect($names, ['seed', 'shuffleCount', 'playerDeck', 'infectionDeck']))->toBe([])
        ->and(json_encode($answer))->not->toContain(MatchState::of($game)->position->seed);
});

it('plays on a match that was saved by 1.7.0, and takes back its next action', function () {
    // Bots that only discard, stop and go on, so that chance does not decide if the team lives to the turn of the person.
    $this->app->bind(EasyBot::class, fn () => new class implements Bot
    {
        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            return array_last($legalActions);
        }
    });
    $game = $this->playAsGuest()->startMatch(2);
    $saved = json_decode((string) file_get_contents(base_path('tests/Fixtures/Games/FourFevers/match-1.7.0.json')), true, flags: JSON_THROW_ON_ERROR);
    $game->state = $saved['state'];
    $game->save();
    // It was saved in the turn of a bot.
    app(SaveMatch::class)->handle($game, app(RunBots::class)->handle(MatchState::of($game), $game->botLevels()));
    $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()
        ->assertJsonPath('activeSeat', 0)
        ->assertJsonPath('phase', 'actions')
        ->assertJsonMissing(TAKE_BACK);
    $before = storedPosition($game);

    ($this->play)($game, DRIVE);
    ($this->play)($game, TAKE_BACK);

    expect(storedPosition($game))->toBe($before);
});

it('takes back and repeats every action of a whole match, with as many in the list as were used', function (int $number) {
    $game = $this->playAsGuest()->startMatch($number); // Before the seeded bot, which must not play in the match that chance dealt.
    $game->events()->delete();
    $random = new Randomizer(new Mt19937($number));
    $easyBot = app(EasyBot::class);
    $this->app->bind(EasyBot::class, fn () => new class($easyBot, $random) implements Bot
    {
        public function __construct(private EasyBot $bot, private Randomizer $random) {}

        public function choose(GameState $seen, int $seat, array $legalActions, Randomizer $random, array $refusingSeats = []): Action
        {
            return $this->bot->choose($seen, $seat, $legalActions, $this->random, $refusingSeats);
        }
    });
    $this->putPosition($game, MatchFixture::engine()->start($number + 1, Difficulty::Introductory, "take back {$number}")->state->with(activeSeat: 0));
    $any = fn (array $values): mixed => $values[$random->getInt(0, count($values) - 1)];
    $isStopped = fn (): bool => $game->events()->whereIn('type', ['turn_started', 'passed', 'action_taken_back'])->orderByDesc('sequence')->value('type') === 'passed';
    $answer = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->json();
    $takenBack = 0;

    for ($step = 0; $step < 1000 && $answer['status'] === 'playing'; $step++) {
        $actions = array_filter($answer['legalActions'], fn (array $action) => $action !== TAKE_BACK);
        $kind = $any(array_values(array_unique(array_column($actions, 'kind'))));
        $place = $any(array_keys(array_filter($actions, fn (array $action) => $action['kind'] === $kind)));
        $extra = $kind === 'order_forecast' ? ['cards' => $answer['forecast']] : [];
        [$previous, $before] = [$answer, storedPosition($game)];
        $answer = $this->sendAction($game, $previous['version'], $place, $extra)->assertOk()->json();

        $canTakeBack = $answer['status'] === 'playing'
            && $previous['activeSeat'] === 0
            && $answer['activeSeat'] === 0
            && $answer['actionsLeft'] < $previous['actionsLeft']
            && ! in_array('event_played', array_column($answer['events'], 'type'), true);

        if ($canTakeBack) {
            $back = $this->sendAction($game, $answer['version'], count($answer['legalActions']) - 1)->assertOk()->json();
            $takenBack++;

            expect(storedPosition($game))->toBe($before)
                ->and($back['taken'])->toBe($previous['taken'])
                ->and($back['legalActions'])->toBe($previous['legalActions']);
            $answer = $this->sendAction($game, $back['version'], $place, $extra)->assertOk()->json();
        }

        if (! $isStopped()) {
            expect($answer['taken'])->toHaveCount(4 - $answer['actionsLeft']);
        }
    }

    expect($answer['status'])->toBe('finished')
        ->and($takenBack)->toBeGreaterThan(10);
})->with([1, 2, 3]);
