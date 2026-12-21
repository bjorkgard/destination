<?php

namespace App\Actions\Players;

use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\DestinationGoteborg\VehicleType;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;

/**
 * @phpstan-type Split array{
 *     games: int,
 *     wins: int,
 *     leftEarly: int,
 *     totalPoints: int,
 *     bestScore: int|null,
 *     tripsCompleted: int,
 *     tripsMissed: int,
 *     longestRoute: int,
 *     favouriteType: array{type: string, cars: int}|null,
 *     streak: int,
 *     recent: list<array{date: string, score: int, placement: int, isWin: bool, leftEarly: bool}>,
 * }
 */
final readonly class SummarizeGames
{
    /** How many games the points over time show. */
    public const int RECENT_GAMES = 20;

    /**
     * Sum up the finished games of a player from the results of their seats, in one query. Only Destination Göteborg
     * counts, until each game has its own statistics (T22). Games with another person who sat in them at the start count
     * apart from games against bots only. A game left early counts as played, never as won.
     *
     * The claims count every route over all games, by route ID. The latest seat with a longest route of 1 car or more is
     * the one whose flight the profile shows.
     *
     * @return array{statistics: array{people: Split, bots: Split}, claims: array<string, int>, latestRouteSeat: GameSeat|null}
     */
    public function handle(User $user): array
    {
        // A join, not a subquery per seat, which MySQL may run as a scan of the whole table for every seat.
        $seats = GameSeat::query()
            ->select(array_map(fn (string $column) => "game_seats.{$column}", [
                'id', 'game_id', 'seat', 'score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes', 'left_early',
                'finished_at',
            ]))
            ->selectRaw('count(others.id) as people')
            ->leftJoin('game_seats as others', fn (JoinClause $others) => $others
                ->on('others.game_id', '=', 'game_seats.game_id')
                ->on('others.id', '!=', 'game_seats.id')
                ->whereNull('others.bot_level'))
            ->join('games', 'games.id', '=', 'game_seats.game_id')
            ->where('games.board_game_key', app(DestinationGoteborg::class)->key())
            ->where('game_seats.user_id', $user->id)
            ->whereNotNull('game_seats.finished_at')
            ->groupBy('game_seats.id')
            ->orderBy('game_seats.finished_at')
            ->orderBy('game_seats.id')
            ->get();

        [$withPeople, $againstBots] = $seats->partition(fn (GameSeat $seat) => $seat->getAttribute('people') > 0);

        return [
            'statistics' => ['people' => $this->split($withPeople->values()), 'bots' => $this->split($againstBots->values())],
            'claims' => $seats->flatMap(fn (GameSeat $seat) => $seat->claimed_routes ?? [])->countBy()->all(),
            'latestRouteSeat' => $seats->last(fn (GameSeat $seat) => $seat->longest_route > 0),
        ];
    }

    /**
     * @param  Collection<int, GameSeat>  $seats  Oldest first.
     * @return Split
     */
    private function split(Collection $seats): array
    {
        $isWin = fn (GameSeat $seat) => $seat->placement === 1 && ! $seat->left_early;
        $scores = $seats->map(fn (GameSeat $seat) => (int) $seat->score)->all();
        $cars = [];

        foreach ($seats as $seat) {
            foreach ($seat->cars_by_type ?? [] as $type => $count) {
                $cars[$type] = ($cars[$type] ?? 0) + $count;
            }
        }

        // Route types only, so taxis are left out. A tie goes to the type that comes first.
        $favourite = null;

        foreach (VehicleType::routeTypes() as $type) {
            if (($cars[$type->value] ?? 0) > ($favourite['cars'] ?? 0)) {
                $favourite = ['type' => $type->value, 'cars' => $cars[$type->value]];
            }
        }

        return [
            'games' => $seats->count(),
            'wins' => $seats->filter($isWin)->count(),
            'leftEarly' => $seats->where('left_early', true)->count(),
            'totalPoints' => array_sum($scores),
            'bestScore' => $scores === [] ? null : max($scores),
            'tripsCompleted' => (int) $seats->sum('trips_completed'),
            'tripsMissed' => (int) $seats->sum('trips_missed'),
            'longestRoute' => (int) $seats->max('longest_route'),
            'favouriteType' => $favourite,
            'streak' => $seats->reverse()->takeWhile($isWin)->count(),
            'recent' => array_values($seats->slice(-self::RECENT_GAMES)->map(fn (GameSeat $seat) => [
                'date' => $seat->finished_at->translatedFormat('j M'),
                'score' => $seat->score,
                'placement' => $seat->placement,
                'isWin' => $isWin($seat),
                'leftEarly' => $seat->left_early,
            ])->all()),
        ];
    }
}
