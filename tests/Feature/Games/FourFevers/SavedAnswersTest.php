<?php

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\BuildStation;
use App\Games\FourFevers\Actions\Discard;
use App\Games\FourFevers\Actions\FetchEvent;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Actions\SaveMatch;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use App\Models\Game;
use Illuminate\Support\Str;
use Symfony\Component\Finder\Finder;
use Tests\Unit\Games\FourFevers\MatchFixture;

/*
 * The answers that the tests of the page read, so that its types cannot drift from the server. Regenerate them with
 * `GOLDEN_UPDATE=1 php artisan test --compact tests/Feature/Games/FourFevers/SavedAnswersTest.php`.
 */
const SAVED_ANSWERS = 'tests/Fixtures/Games/FourFevers/answers';

/**
 * The actions in order, with all that happened.
 *
 * @param  array{int, Action}  ...$steps  The seat, and what it does.
 */
function afterSteps(GameState|Transition $start, array ...$steps): Transition
{
    $transition = $start instanceof Transition ? $start : new Transition($start);

    foreach ($steps as [$seat, $action]) {
        $transition = $transition->and(MatchFixture::engine()->apply($transition->state, $seat, $action));
    }

    return $transition;
}

/**
 * Seat 0 is the person. Together they have every kind of action and every type of event.
 *
 * @return array<string, Transition>
 */
function positionsToSave(): array
{
    $at = MatchFixture::position(...);
    $start = MatchFixture::engine()->start(3, Difficulty::Standard, 'saved 2');

    return [
        'start' => $start,
        'operations-expert' => afterSteps($at([
            [Role::OperationsExpert, 'helsinki', ['goteborg', 'riga']],
            [Role::Medic, 'goteborg', []],
            [Role::Dispatcher, 'hanoi', ['cebu']],
        ], stations: ['goteborg', 'hanoi', 'tunis'], pieces: ['goteborg' => ['glass' => 2, 'moss' => 1]]), [0, new Move(MoveKind::DriveOrFerry, 'goteborg')]),
        'six-stations' => afterSteps($at([
            [Role::OperationsExpert, 'goteborg', ['cebu', 'government-grant']],
            [Role::QuarantineSpecialist, 'porto', []],
        ], stations: ['goteborg', 'hanoi', 'tunis', 'havana', 'perth', 'nairobi']), [0, new Move(MoveKind::StationFlight, 'riga', card: 'cebu')]),
        'dispatcher' => afterSteps($at([
            [Role::Dispatcher, 'tunis', ['porto', 'havana']],
            [Role::QuarantineSpecialist, 'porto', []],
            [Role::Researcher, 'hanoi', []],
        ], stations: ['porto', 'hanoi']), [0, new Move(MoveKind::ToPawn, 'tunis', pawn: 2)], [2, new Answer(true)]),
        'contingency-planner' => afterSteps($at([
            [Role::ContingencyPlanner, 'goteborg', ['one-quiet-night', 'riga']],
            [Role::Medic, 'goteborg', ['goteborg']],
        ], playerDiscard: ['airlift', 'cebu']), [0, new PlayEvent(Event::OneQuietNight)]),
        'stored-event' => afterSteps($at([
            [Role::ContingencyPlanner, 'riga', ['riga']],
            [Role::Medic, 'goteborg', []],
        ], playerDiscard: ['airlift']), [0, new FetchEvent(Event::Airlift)]),
        'researcher' => afterSteps($at([
            [Role::Researcher, 'riga', ['cebu', 'hanoi', 'government-grant']],
            [Role::Scientist, 'riga', ['porto']],
            [Role::Medic, 'riga', ['riga']],
        ]), [0, new ShareKnowledge('hanoi', 0, 1)], [1, new Answer(false)]),
        'beside-researcher' => afterSteps($at([
            [Role::Medic, 'riga', ['dakar']],
            [Role::Researcher, 'riga', ['porto', 'cebu', 'riga']],
        ], pieces: ['riga' => ['glass' => 3, 'static' => 1]]), [0, new ShareKnowledge('porto', 1, 0)], [1, new Answer(true)]),
        'six-cards-for-cure' => afterSteps($at([
            [Role::QuarantineSpecialist, 'goteborg', ['riga', 'porto', 'athens', 'dublin', 'prague', 'krakow']],
            [Role::Dispatcher, 'goteborg', []],
        ], cured: [Fever::Moss], pieces: ['goteborg' => ['glass' => 3, 'moss' => 2, 'static' => 2]]), [0, new Treat(Fever::Static)]),
        'scientist' => afterSteps($at([
            [Role::Scientist, 'goteborg', ['accra', 'dakar', 'tunis', 'luanda', 'nairobi']],
            [Role::Dispatcher, 'riga', []],
        ])),
        'cure-beside-medic' => afterSteps($at([
            [Role::Scientist, 'goteborg', ['riga', 'porto', 'athens', 'dublin']],
            [Role::Medic, 'riga', []],
        ], pieces: ['riga' => ['glass' => 2]]), [0, new FindCure(Fever::Glass, ['riga', 'porto', 'athens', 'dublin'])]),
        'asked-for-card' => afterSteps($at([
            [Role::Medic, 'riga', ['riga']],
            [Role::Scientist, 'riga', []],
        ], activeSeat: 1), [1, new ShareKnowledge('riga', 0, 1)]),
        'asked-to-move' => afterSteps($at([
            [Role::Medic, 'riga', []],
            [Role::Dispatcher, 'goteborg', ['airlift']],
        ], activeSeat: 1), [1, new Move(MoveKind::ToPawn, 'goteborg', pawn: 0)], [0, new Answer(false)], [1, new PlayEvent(Event::Airlift, pawn: 0, cityId: 'cebu')]),
        'forecast-of-three' => afterSteps($at([
            [Role::Medic, 'goteborg', ['forecast']],
            [Role::Scientist, 'riga', []],
        ], infectionDeck: ['havana', 'denver', 'salvador']), [0, new PlayEvent(Event::Forecast)]),
        'over-the-limit' => afterSteps($at([
            [Role::Medic, 'goteborg', ['one-quiet-night', 'resilient-population', 'riga', 'porto', 'cebu', 'hanoi', 'dakar']],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Draw, playerDeck: ['accra', 'busan', 'perth'], infectionDiscard: ['denver', 'tunis']), [0, new GoOn], [0, new Discard('riga')]),
        'draw' => afterSteps($at([
            [Role::Medic, 'riga', ['riga']],
            [Role::Scientist, 'riga', []],
        ], actionsLeft: 3), [0, new BuildStation(movedFrom: null)], [0, new Pass]),
        'turn-of-bot' => afterSteps($at([
            [Role::Medic, 'goteborg', ['airlift', 'one-quiet-night', 'cebu']],
            [Role::Scientist, 'riga', ['forecast']],
        ], activeSeat: 1, infectionDeck: ['havana', 'denver', 'salvador']), [1, new PlayEvent(Event::Forecast)], [1, new OrderForecast(['salvador', 'havana', 'denver'])]),
        'epidemic-in-turn-of-bot' => afterSteps($at([
            [Role::Medic, 'goteborg', ['one-quiet-night', 'resilient-population']],
            [Role::Scientist, 'riga', []],
        ], activeSeat: 1, phase: Phase::Draw, playerDeck: ['epidemic', 'cebu', 'hanoi'], infectionDeck: ['havana', 'perth'], infectionDiscard: ['denver']), [1, new GoOn]),
        'second-epidemic' => afterSteps($at([
            [Role::Medic, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Draw, playerDeck: ['epidemic', 'epidemic', 'hanoi'], infectionDeck: ['havana', 'cebu', 'perth'], infectionDiscard: ['denver'], pieces: ['perth' => ['static' => 1]]), [0, new GoOn], [0, new GoOn]),
        // Kraków breaks out, then Prague. Bucharest is linked to the city of the Quarantine Specialist.
        'chain-of-outbreaks' => afterSteps($at([
            [Role::QuarantineSpecialist, 'athens', ['riga', 'one-quiet-night']],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Spread, infectionDeck: ['krakow', 'cebu', 'perth'], pieces: ['krakow' => ['glass' => 3], 'prague' => ['glass' => 3]]), [0, new GoOn], [0, new GoOn]),
        'quiet-night' => afterSteps($at([
            [Role::Medic, 'goteborg', ['resilient-population']],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Spread, quietNights: 1, infectionDiscard: ['denver', 'tunis', 'cebu']), [0, new PlayEvent(Event::ResilientPopulation, cityId: 'tunis')], [0, new GoOn]),
        'lost-by-outbreaks' => afterSteps($at([
            [Role::Medic, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::InfectionCard, infectionCardsLeft: 2, outbreaks: 7, infectionDeck: ['hanoi', 'cebu'], pieces: ['hanoi' => ['static' => 3]]), [0, new GoOn]),
        'lost-by-pieces' => afterSteps($at([
            [Role::Medic, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::InfectionCard, infectionCardsLeft: 2, infectionDeck: ['dakar', 'cebu'], pieces: array_fill_keys(
            ['accra', 'alexandria', 'cape-town', 'casablanca', 'luanda', 'muscat', 'nairobi', 'tunis'],
            ['moss' => 3],
        )), [0, new GoOn]),
        'lost-by-cards' => afterSteps($at([
            [Role::Medic, 'goteborg', []],
            [Role::Scientist, 'riga', []],
        ], phase: Phase::Draw, playerDeck: ['cebu']), [0, new GoOn]),
        'won' => afterSteps($at([
            [Role::Medic, 'goteborg', ['riga', 'porto', 'athens', 'dublin', 'prague']],
            [Role::Scientist, 'riga', []],
        ], cured: [Fever::Moss, Fever::Static, Fever::Ember]), [0, new FindCure(Fever::Glass, ['riga', 'porto', 'athens', 'dublin', 'prague'])]),
    ];
}

/**
 * What the person has chosen, one after another. Only a match that is played knows what can be taken back.
 *
 * @return array<string, list<array<string, mixed>>>
 */
function choicesToSave(): array
{
    $two = [['kind' => 'treat', 'fever' => 'glass'], ['kind' => 'move', 'way' => 'drive-or-ferry', 'cityId' => 'helsinki']];

    return [
        'two-actions' => $two,
        'taken-back' => [...$two, ['kind' => 'take_back']],
        'before-the-draw' => [...$two, ['kind' => 'pass']],
    ];
}

/**
 * JSON with a line for each value, and for each item of a list of objects.
 */
function linesOf(object $answer): string
{
    $encode = fn (mixed $value): string => json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRESERVE_ZERO_FRACTION);
    $lines = array_map(
        fn (string $name, mixed $value): string => $encode($name).': '.(is_array($value) && is_object($value[0] ?? null)
            ? "[\n        ".implode(",\n        ", array_map($encode, $value))."\n    ]"
            : $encode($value)),
        array_keys(get_object_vars($answer)),
        get_object_vars($answer),
    );

    return "{\n    ".implode(",\n    ", $lines)."\n}\n";
}

/**
 * MySQL gives the keys of a stored object in an order of its own.
 */
function withSortedKeys(mixed $value): mixed
{
    if (is_object($value)) {
        $values = get_object_vars($value);
        ksort($values);

        return (object) array_map(withSortedKeys(...), $values);
    }

    return is_array($value) ? array_map(withSortedKeys(...), $value) : $value;
}

function assertSavedAnswer(string $name, object $answer): void
{
    $path = base_path(SAVED_ANSWERS."/{$name}.json");

    if (getenv('GOLDEN_UPDATE') === '1') {
        file_put_contents($path, linesOf($answer));
    }

    expect(linesOf(withSortedKeys($answer)))->toBe(
        linesOf(withSortedKeys(json_decode(file_get_contents($path)))),
        "The saved answer {$name} differs from what the page now gets. Regenerate as the top of this file says, and then make the page follow.",
    );
}

beforeEach(function () {
    $this->startToSave = function (int $seats): Game {
        $game = $this->playAsGuest()->startMatch($seats - 1);
        $game->events()->delete(); // They are of the match that chance dealt.

        foreach (['Ingrid', 'Maximilian', 'Alexandra'] as $index => $bot) {
            $game->seats()->where('seat', $index + 1)->update(['name' => $bot]);
        }

        return $game->refresh();
    };
    $this->assertSaved = function (string $name, Game $game): void {
        $answer = $this->getJson(route('four-fevers.matches.state.show', $game))->assertOk()->getData();
        $answer->id = 'saved';

        assertSavedAnswer($name, $answer);
    };
});

it('sends what the tests of the page read', function (string $name, Transition $transition) {
    $game = ($this->startToSave)(count($transition->state->seats));

    app(SaveMatch::class)->handle($game, new MatchState($transition->state, events: $transition->events));

    ($this->assertSaved)($name, $game);
})->with(fn () => array_map(null, array_keys(positionsToSave()), positionsToSave()));

it('sends what the tests of the page read of a turn that is played', function (string $name, array $choices) {
    $game = ($this->startToSave)(2);
    $this->putPosition($game, MatchFixture::position([
        [Role::Medic, 'goteborg', ['riga', 'cebu']],
        [Role::Scientist, 'hanoi', []],
    ], pieces: ['goteborg' => ['glass' => 2]]));

    foreach ($choices as $choice) {
        $this->choose($game, $choice)->assertOk();
    }

    ($this->assertSaved)($name, $game);
})->with(fn () => array_map(null, array_keys(choicesToSave()), choicesToSave()));

it('sends the map and the rules that the tests of the page read', function () {
    $game = $this->playAsGuest()->matchAt([[Role::Medic, 'goteborg', []], [Role::Scientist, 'riga', []]]);
    $page = $this->get(route('four-fevers.matches.show', $game))->assertOk();

    assertSavedAnswer('page', json_decode(json_encode([...$page->inertiaProps('map'), 'rules' => $page->inertiaProps('rules')])));
});

it('has a saved answer for each position and no other', function () {
    $files = array_map(fn (string $path) => basename($path, '.json'), glob(base_path(SAVED_ANSWERS.'/*.json')));

    expect($files)->toEqualCanonicalizing([...array_keys(positionsToSave()), ...array_keys(choicesToSave()), 'page']);
});

it('saves every kind of action and every type of event that the engine makes', function () {
    $answers = array_map(fn (string $name) => json_decode(file_get_contents(base_path(SAVED_ANSWERS."/{$name}.json")), true), [...array_keys(positionsToSave()), ...array_keys(choicesToSave())]);
    $kinds = array_column(array_merge(...array_column($answers, 'legalActions')), 'kind');
    $types = array_column(array_merge(...array_column($answers, 'events')), 'type');

    $actions = array_filter(
        array_map(fn (string $path) => 'App\\Games\\FourFevers\\Actions\\'.basename($path, '.php'), glob(app_path('Games/FourFevers/Actions/*.php'))),
        fn (string $class) => is_subclass_of($class, Action::class),
    );
    $made = [];

    foreach (Finder::create()->files()->in(app_path('Games/FourFevers'))->name('*.php')->contains('new GameEvent(') as $file) {
        // The first argument, which may choose between two types.
        preg_match_all('/new GameEvent\(([^,\[]+),/', $file->getContents(), $calls);
        preg_match_all('/\'([a-z_]+)\'/', implode(' ', $calls[1]), $names);
        array_push($made, ...$names[1]);
    }

    expect(array_values(array_unique($kinds)))->toEqualCanonicalizing(array_map(fn (string $class) => Str::snake(class_basename($class)), array_values($actions)))->toHaveCount(13)
        ->and(array_values(array_unique($types)))->toEqualCanonicalizing(array_values(array_unique($made)))->toHaveCount(31);
});
