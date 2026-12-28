<?php

namespace Tests\Unit\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\IllegalAction;
use App\Games\FourFevers\Map\CityMap;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\Transition;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Whole matches on the real map, from `start()` to the end, with only legal actions.
 */
final class MatchFixture
{
    public const string TWO_PLAYER_SEED = 'won 242';

    public static function engine(): Engine
    {
        return new Engine(CityMap::fromFile(__DIR__.'/../../../../resources/games/four-fevers/map.json'));
    }

    /**
     * Give the seats these roles in place of those that the seed dealt.
     */
    public static function withRoles(GameState $state, Role ...$roles): GameState
    {
        foreach ($roles as $seat => $role) {
            $state = $state->withSeat($seat, role: $role);
        }

        return $state;
    }

    /**
     * A match where seat 0 has the turn with four actions, set up by hand. The board has no pieces, and the only station is in Göteborg.
     *
     * @param  list<array{Role, string, list<string>}>  $seats  The role, the city and the cards of each.
     */
    public static function position(array $seats, mixed ...$changes): GameState
    {
        $state = self::engine()->start(count($seats), Difficulty::Standard, 'alpha')->state->with(...[
            'activeSeat' => 0,
            'fevers' => [
                'americas' => Fever::Ember,
                'europe' => Fever::Glass,
                'africa-and-the-gulf' => Fever::Moss,
                'asia-and-the-pacific' => Fever::Static,
            ],
            'pieces' => [],
            ...$changes,
        ]);

        foreach ($seats as $seat => [$role, $cityId, $cards]) {
            $state = $state->withSeat($seat, role: $role, cityId: $cityId, cards: $cards);
        }

        return $state;
    }

    /**
     * The legal actions of one class for the seat.
     *
     * @param  class-string<Action>  $class
     * @return list<Action>
     */
    public static function legal(GameState $state, string $class, int $seat = 0): array
    {
        return array_values(array_filter(
            self::engine()->legalActions($state, $seat),
            fn (Action $action) => $action instanceof $class,
        ));
    }

    public static function refuses(GameState $state, int $seat, Action ...$actions): void
    {
        foreach ($actions as $action) {
            expect(fn () => self::engine()->apply($state, $seat, $action))->toThrow(IllegalAction::class, "seat {$seat}");
        }
    }

    /**
     * A match to its end, or 2,000 actions, where any seat that may act takes a random kind of legal action, and then one of that kind.
     * One of all actions would nearly always be a flight, and never build or share. No one passes, so that each turn does more.
     * A number always gives the same match.
     *
     * @return non-empty-list<Transition>
     */
    public static function random(int $number): array
    {
        $random = new Randomizer(new Mt19937($number));
        $start = self::engine()->start(2 + $number % 3, Difficulty::cases()[$number % 3], "the secret seed {$number}");

        return self::play([$start], function (array $choices) use ($random): array {
            $choices = array_values(array_filter($choices, fn (array $choice) => ! $choice[1] instanceof Pass));
            $kinds = array_values(array_unique(array_map(fn (array $choice) => $choice[1]::class, $choices)));
            $kind = $kinds[$random->getInt(0, count($kinds) - 1)];
            $ofKind = array_values(array_filter($choices, fn (array $choice) => $kind === $choice[1]::class));

            return $ofKind[$random->getInt(0, count($ofKind) - 1)];
        });
    }

    /**
     * Two players who find a cure when they can, and otherwise pass, with a player deck that gives them what they need.
     *
     * @return non-empty-list<Transition>
     */
    public static function won(): array
    {
        // Seat 0 is dealt Havana, Montevideo, Salvador and Busan, and seat 1 Brisbane, Perth, Sapporo and Bucharest.
        $start = self::startOfTwo();
        $draws = [
            'denver', 'houston',
            'cebu', 'hanoi',
            'accra', 'airlift',
            'porto', 'riga',
            'dakar', 'tunis',
            'athens', 'dublin',
            'luanda', 'nairobi',
            'forecast', 'epidemic',
        ];
        $rest = $start->state->playerDeck;

        foreach ($draws as $card) {
            unset($rest[array_search($card, $rest, true)]);
        }

        return self::play([new Transition($start->state->with(playerDeck: [...$draws, ...$rest]), $start->events)], self::cureOrPass(...));
    }

    /**
     * The won match up to the second turn of seat 1, a Medic, who then drives to a city with pieces of a cured fever.
     *
     * @return non-empty-list<Transition>
     */
    public static function wonUpToMedicClearing(): array
    {
        $transitions = self::won();
        $turnOfMedic = array_find_key($transitions, fn (Transition $transition) => count($transition->state->cured) === 2
            && $transition->state->activeSeat === 1
            && $transition->state->actionsLeft === Rules::ACTIONS);
        $transitions = array_slice($transitions, 0, $turnOfMedic + 1);

        foreach (['helsinki', 'tashkent', 'kathmandu', 'chittagong'] as $cityId) {
            $transitions[] = self::engine()->apply(array_last($transitions)->state, 1, new Move(MoveKind::DriveOrFerry, $cityId));
        }

        return $transitions;
    }

    /**
     * The same two players with the decks as they were shuffled.
     *
     * @return non-empty-list<Transition>
     */
    public static function lost(): array
    {
        return self::play([self::startOfTwo()], self::cureOrPass(...));
    }

    /**
     * The seed deals a Scientist, but here every cure costs five cards.
     */
    private static function startOfTwo(): Transition
    {
        $start = self::engine()->start(2, Difficulty::Introductory, self::TWO_PLAYER_SEED);

        return new Transition(self::withRoles($start->state, Role::ContingencyPlanner, Role::Medic), $start->events);
    }

    /**
     * @param  non-empty-list<Transition>  $transitions
     * @param  callable(non-empty-list<array{int, Action}>): array{int, Action}  $choose
     * @return non-empty-list<Transition>
     */
    private static function play(array $transitions, callable $choose): array
    {
        $engine = self::engine();

        while (($choices = self::choices($engine, array_last($transitions)->state)) !== [] && count($transitions) <= 2000) {
            $transitions[] = $engine->apply(array_last($transitions)->state, ...$choose($choices));
        }

        return $transitions;
    }

    /**
     * @return list<array{int, Action}>
     */
    private static function choices(Engine $engine, GameState $state): array
    {
        $choices = [];

        foreach (array_keys($state->seats) as $seat) {
            foreach ($engine->legalActions($state, $seat) as $action) {
                $choices[] = [$seat, $action];
            }
        }

        return $choices;
    }

    /**
     * The last legal action that is not an event is to pass, to go on, or to discard the newest card.
     *
     * @param  non-empty-list<array{int, Action}>  $choices
     * @return array{int, Action}
     */
    private static function cureOrPass(array $choices): array
    {
        return array_find($choices, fn (array $choice) => $choice[1] instanceof FindCure)
            ?? array_last(array_filter($choices, fn (array $choice) => ! $choice[1] instanceof PlayEvent));
    }
}
