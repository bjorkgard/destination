<?php

namespace App\Actions\Players;

use App\Enums\GameStatus;
use App\Games\GameRegistry;
use App\Models\BoardGame;
use App\Models\Game;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Collection;

/**
 * @phpstan-type OpenMatch array{address: string, roomCode: string|null, withPeople: bool, changed: string, changedAt: int}
 */
final readonly class OpenMatches
{
    /** How many matches each game shows. */
    private const int SHOWN = 10;

    public function __construct(private GameRegistry $registry) {}

    /**
     * Get the running matches and the open rooms of the player and of this browser, in one query: the running ones first,
     * and the latest changed first. One without an address is left out.
     *
     * @param  Collection<int, BoardGame>  $games  Those that the visitor may see.
     * @param  string|null  $guestHash  Null for a browser without a guest cookie.
     * @return array<string, list<OpenMatch>> By game slug.
     */
    public function handle(Collection $games, ?User $user, ?string $guestHash): array
    {
        // Without an owner to look for, the query would find every seat.
        $matches = $user === null && $guestHash === null
            ? collect()
            : $this->matches($games->pluck('key')->all(), $user, $guestHash)->groupBy('board_game_key');

        return $games->mapWithKeys(fn (BoardGame $game) => [
            $game->slug => array_values($matches->get($game->key, collect())
                // Lazy, so that addresses are made only until there are enough.
                ->lazy()
                ->map(fn (Game $match) => $this->row($game, $match))
                ->filter()
                ->take(self::SHOWN)
                ->all()),
        ])->all();
    }

    /**
     * @param  array<int, string>  $keys
     * @return Collection<int, Game> Without state and seed, each with `people`, the number of other people who sit in it.
     */
    private function matches(array $keys, ?User $user, ?string $guestHash): Collection
    {
        // Not by Game::seatOf(), which needs all seats and takes a bot for a guest without a hash.
        return Game::query()
            ->select(['games.id', 'games.code', 'games.status', 'games.updated_at', 'games.board_game_key', 'game_seats.left_at'])
            ->selectRaw('count(others.id) as people')
            ->join('game_seats', 'game_seats.game_id', '=', 'games.id')
            ->leftJoin('game_seats as others', fn (JoinClause $others) => $others
                ->on('others.game_id', '=', 'games.id')
                ->on('others.id', '!=', 'game_seats.id')
                ->whereNull('others.bot_level'))
            ->whereIn('games.board_game_key', $keys)
            ->whereIn('games.status', [GameStatus::Playing, GameStatus::Lobby])
            ->where(fn (Builder $seats) => $seats
                ->when($user, fn (Builder $seats, User $user) => $seats->where('game_seats.user_id', $user->id))
                ->when($guestHash !== null, fn (Builder $seats) => $seats->orWhere(fn (Builder $guestSeats) => $guestSeats
                    ->where('game_seats.guest_hash', $guestHash)
                    ->when($user, fn (Builder $guestSeats, User $user) => $guestSeats
                        ->whereNotIn('game_seats.id', $user->declinedGuestSeats()->select('game_seats.id'))))))
            ->groupBy('games.id', 'game_seats.id')
            ->orderByDesc('games.updated_at')
            ->orderByDesc('games.id')
            // In one match the seat of the account comes before that of the browser, which has no account.
            ->orderByDesc('game_seats.user_id')
            ->get()
            ->toBase()
            // Before the left seats go: an account that left a match has left it in this browser too.
            ->unique('id')
            ->whereNull('left_at')
            ->filter(fn (Game $match) => $match->status === GameStatus::Playing || $match->isOpenRoom())
            ->sortBy(fn (Game $match) => $match->status === GameStatus::Lobby);
    }

    /**
     * @return OpenMatch|null Null for a match without an address.
     */
    private function row(BoardGame $game, Game $match): ?array
    {
        $roomCode = $match->status === GameStatus::Lobby ? (string) $match->code : null;
        $address = $roomCode === null
            ? $this->registry->pageFor($game, 'matches.show', $match->id)
            : $this->registry->pageFor($game, 'rooms.show', $roomCode);

        return $address === null ? null : [
            'address' => $address,
            'roomCode' => $roomCode,
            'withPeople' => $match->getAttribute('people') > 0,
            'changed' => $match->updated_at->diffForHumans(),
            'changedAt' => $match->updated_at->getTimestamp(),
        ];
    }
}
