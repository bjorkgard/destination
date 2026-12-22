<?php

namespace App\Actions\Players;

use App\Models\BoardGame;
use App\Models\GameSeat;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;

/**
 * @phpstan-type Tally array{games: int, wins: int}
 * @phpstan-type Statistics array{games: int, wins: int, leftEarly: int, streak: int}
 * @phpstan-type Points array{
 *     total: int,
 *     best: int,
 *     recent: list<array{date: string, score: int, placement: int|null, isWin: bool, leftEarly: bool}>,
 * }
 * @phpstan-type PlayedGame array{slug: string, name: string, lastPlayed: string, people: Tally, bots: Tally}
 */
final readonly class SummarizeGames
{
    /** How many games the points over time show. */
    public const int RECENT_GAMES = 20;

    /**
     * Sum up the finished games of a player that the viewer may see, from the results of their seats, in one query.
     * Games with another person who sat in them at the start count apart from games against bots only. A game left early
     * counts as played, never as won.
     *
     * One game is shown alone: the only one played, or else the played one with the slug asked for. Any other slug counts
     * as none, so that a hidden game never shows that it exists.
     *
     * @param  User|string  $player  An account, or the guest hash of a guest, whose seats are kept until `game:clean` clears them.
     * @param  mixed  $slug  From the address, so it can be anything.
     * @return array{
     *     summary: array{games: list<PlayedGame>, statistics: array{people: Statistics, bots: Statistics}},
     *     points: array{people: Points|null, bots: Points|null}|null,
     *     shown: array{game: BoardGame, seats: Collection<int, GameSeat>}|null,
     * }
     */
    public function handle(User|string $player, ?User $viewer, mixed $slug = null): array
    {
        $games = BoardGame::query()->visibleTo($viewer)->get(['key', 'slug', 'name'])->keyBy('key');
        $seats = $this->finishedSeats($player, $games->pluck('key')->all());
        // From the newest seat, so that the game played latest comes first.
        $played = $seats->reverse()->groupBy('board_game_key')
            ->map(fn (Collection $gameSeats, int|string $key) => ['game' => $games[$key], 'seats' => $gameSeats->reverse()->values()])
            ->values();
        $shown = $played->count() === 1
            ? $played->first()
            : $played->first(fn (array $entry) => $entry['game']->slug === $slug);

        return [
            'summary' => [
                'games' => array_values($played->map(fn (array $entry) => [
                    'slug' => $entry['game']->slug,
                    'name' => $entry['game']->name,
                    'lastPlayed' => $this->date($entry['seats']->last()->finished_at),
                    ...$this->perSplit($entry['seats'], $this->tally(...)),
                ])->all()),
                'statistics' => $this->perSplit($shown['seats'] ?? $seats, $this->statistics(...)),
            ],
            'points' => $shown === null ? null : $this->perSplit($shown['seats'], $this->points(...)),
            'shown' => $shown,
        ];
    }

    /**
     * @param  array<int, string>  $keys
     * @return Collection<int, GameSeat> Oldest first, each with its `board_game_key` and `people`, the number of other people who sat in the game.
     */
    private function finishedSeats(User|string $player, array $keys): Collection
    {
        // A join, not a subquery per seat, which MySQL may run as a scan of the whole table for every seat.
        return GameSeat::query()
            ->select(array_map(fn (string $column) => "game_seats.{$column}", [
                'id', 'game_id', 'seat', 'score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes', 'left_early',
                'finished_at',
            ]))
            ->addSelect('games.board_game_key')
            ->selectRaw('count(others.id) as people')
            ->leftJoin('game_seats as others', fn (JoinClause $others) => $others
                ->on('others.game_id', '=', 'game_seats.game_id')
                ->on('others.id', '!=', 'game_seats.id')
                ->whereNull('others.bot_level'))
            ->join('games', 'games.id', '=', 'game_seats.game_id')
            ->whereIn('games.board_game_key', $keys)
            ->where($player instanceof User ? 'game_seats.user_id' : 'game_seats.guest_hash', $player instanceof User ? $player->id : $player)
            ->whereNotNull('game_seats.finished_at')
            ->groupBy('game_seats.id', 'games.board_game_key')
            ->orderBy('game_seats.finished_at')
            ->orderBy('game_seats.id')
            ->get()
            ->toBase();
    }

    /**
     * @template TSummary
     *
     * @param  Collection<int, GameSeat>  $seats
     * @param  callable(Collection<int, GameSeat>): TSummary  $summarize
     * @return array{people: TSummary, bots: TSummary}
     */
    private function perSplit(Collection $seats, callable $summarize): array
    {
        [$withPeople, $againstBots] = $seats->partition(fn (GameSeat $seat) => $seat->getAttribute('people') > 0);

        return ['people' => $summarize($withPeople), 'bots' => $summarize($againstBots)];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats
     * @return Tally
     */
    private function tally(Collection $seats): array
    {
        return ['games' => $seats->count(), 'wins' => $seats->filter($this->isWin(...))->count()];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats  Oldest first.
     * @return Statistics
     */
    private function statistics(Collection $seats): array
    {
        return [
            ...$this->tally($seats),
            'leftEarly' => $seats->where('left_early', true)->count(),
            'streak' => $seats->reverse()->takeWhile($this->isWin(...))->count(),
        ];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats  Oldest first.
     * @return Points|null Null when no seat has a score.
     */
    private function points(Collection $seats): ?array
    {
        $scored = $seats->whereNotNull('score');

        return $scored->isEmpty() ? null : [
            'total' => (int) $scored->sum('score'),
            'best' => (int) $scored->max('score'),
            'recent' => array_values($scored->slice(-self::RECENT_GAMES)->map(fn (GameSeat $seat) => [
                'date' => $this->date($seat->finished_at),
                'score' => (int) $seat->score,
                'placement' => $seat->placement,
                'isWin' => $this->isWin($seat),
                'leftEarly' => $seat->left_early,
            ])->all()),
        ];
    }

    private function isWin(GameSeat $seat): bool
    {
        return $seat->placement === 1 && ! $seat->left_early;
    }

    private function date(CarbonInterface $date): string
    {
        return $date->translatedFormat($date->isCurrentYear() ? 'j M' : 'j M Y');
    }
}
