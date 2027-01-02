<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\GameState;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Support\Collection;

/**
 * @phpstan-type Split array{
 *     fevers: list<array{fever: string, cured: int, eradicated: int}>,
 *     outbreaks: int,
 *     difficulties: list<array{difficulty: string, games: int, wins: int}>,
 *     roles: list<array{role: string, games: int, wins: int}>,
 * }
 */
final readonly class SummarizeProfile
{
    /**
     * Sum up what the teams of a player did in the finished matches, read from the matches themselves. Matches with
     * another person who sat in them at the start count apart from matches with bots only.
     *
     * @param  Collection<int, GameSeat>  $seats  Each with `people`.
     * @return array{people: Split, bots: Split}
     */
    public function handle(Collection $seats): array
    {
        $positions = Game::query()->whereKey($seats->pluck('game_id'))->get(['id', 'state'])->toBase()
            ->mapWithKeys(fn (Game $game) => [$game->id => MatchState::of($game)->position]);
        [$withPeople, $againstBots] = $seats->partition(fn (GameSeat $seat) => $seat->getAttribute('people') > 0);

        return [
            'people' => $this->split($withPeople, $positions),
            'bots' => $this->split($againstBots, $positions),
        ];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats
     * @param  Collection<string, GameState>  $positions  The last position of each match, by its ID.
     * @return Split
     */
    private function split(Collection $seats, Collection $positions): array
    {
        $played = $positions->only($seats->pluck('game_id'));
        $byDifficulty = $seats->groupBy(fn (GameSeat $seat) => $positions[$seat->game_id]->difficulty->value);
        $byRole = $seats->groupBy(fn (GameSeat $seat) => $positions[$seat->game_id]->seats[$seat->seat]->role->value);

        $difficulties = [];

        foreach (Difficulty::cases() as $difficulty) {
            if ($byDifficulty->has($difficulty->value)) {
                $difficulties[] = ['difficulty' => $difficulty->value, ...$this->tally($byDifficulty[$difficulty->value])];
            }
        }

        $roles = [];

        foreach (Role::cases() as $role) {
            if ($byRole->has($role->value)) {
                $roles[] = ['role' => $role->value, ...$this->tally($byRole[$role->value])];
            }
        }

        // The sort keeps the order of those that are equal.
        usort($roles, fn (array $one, array $other) => $other['games'] <=> $one['games']);

        return [
            'fevers' => array_map(fn (Fever $fever) => [
                'fever' => $fever->value,
                'cured' => $played->filter(fn (GameState $position) => $position->isCured($fever))->count(),
                'eradicated' => $played->filter(fn (GameState $position) => $position->isEradicated($fever))->count(),
            ], Fever::cases()),
            'outbreaks' => (int) $played->sum('outbreaks'),
            'difficulties' => $difficulties,
            'roles' => $roles,
        ];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats
     * @return array{games: int, wins: int}
     */
    private function tally(Collection $seats): array
    {
        return ['games' => $seats->count(), 'wins' => $seats->filter(fn (GameSeat $seat) => $seat->hasWon())->count()];
    }
}
