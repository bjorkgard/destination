<?php

namespace Tests\Unit\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\Map\CityMap;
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
        $start = self::engine()->start(2, Difficulty::Introductory, self::TWO_PLAYER_SEED);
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
     * The same two players with the decks as they were shuffled.
     *
     * @return non-empty-list<Transition>
     */
    public static function lost(): array
    {
        return self::play([self::engine()->start(2, Difficulty::Introductory, self::TWO_PLAYER_SEED)], self::cureOrPass(...));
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
     * The last legal action is to pass, to go on, or to discard the newest card.
     *
     * @param  non-empty-list<array{int, Action}>  $choices
     * @return array{int, Action}
     */
    private static function cureOrPass(array $choices): array
    {
        return array_find($choices, fn (array $choice) => $choice[1] instanceof FindCure) ?? array_last($choices);
    }
}
