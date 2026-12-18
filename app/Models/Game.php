<?php

namespace App\Models;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\DestinationGoteborg\GameEvent as EngineEvent;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\State\GameState;
use App\Games\DestinationGoteborg\Transition;
use App\Jobs\EndTurnAtDeadline;
use App\Jobs\LetBotAct;
use Carbon\CarbonImmutable;
use Database\Factories\GameFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * A game, or a room where people gather before it starts.
 *
 * @property string $id
 * @property string|null $code What people enter to find the room. Null for a game against bots only.
 * @property string $board_game_key The game the match belongs to.
 * @property string|null $board_game_version The game version the match started with. Null for lobbies and for matches started before the version was recorded.
 * @property GameStatus $status
 * @property int $map_version
 * @property string|null $seed Null until the game starts.
 * @property GameState|null $state Null until the game starts.
 * @property int $version
 * @property CarbonImmutable|null $deadline_at When the time of the people who are to act is up. Null when a bot is to act, and always without a code.
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, GameSeat> $seats
 * @property-read Collection<int, GameEvent> $events
 */
#[Fillable(['board_game_key', 'code', 'status', 'map_version', 'seed', 'state', 'version'])]
#[Hidden(['state', 'seed'])]
class Game extends Model
{
    /** @use HasFactory<GameFactory> */
    use HasFactory, HasUuids;

    public const int ROOM_LIFETIME_HOURS = 2;

    /** For a whole turn, and for the starting trips together. */
    private const int TURN_SECONDS = 90;

    /** The time after the deadline in which a move still counts, because it takes time to arrive. */
    private const int GRACE_SECONDS = 1;

    private const int BOT_PAUSE_MILLISECONDS = 1500;

    protected static function booted(): void
    {
        static::updated(function (Game $game) {
            if ($game->isRoom() && $game->wasChanged('version')) {
                GameChanged::dispatch($game->id, $game->version);
            }
        });
    }

    /**
     * @return HasMany<GameSeat, $this>
     */
    public function seats(): HasMany
    {
        return $this->hasMany(GameSeat::class)->orderBy('seat');
    }

    /**
     * @return HasMany<GameEvent, $this>
     */
    public function events(): HasMany
    {
        return $this->hasMany(GameEvent::class);
    }

    /**
     * Get the seat of the player who is logged in, or else of the guest of the browser. A guest seat of the browser in a
     * game where the account sits is reachable only when logged out. Those who left a running game have none.
     */
    public function seatOf(string $guestHash, ?User $user): ?GameSeat
    {
        $seat = ($user === null ? null : $this->seats->firstWhere('user_id', $user->id)) ?? $this->seats->firstWhere('guest_hash', $guestHash);

        return $seat?->left_at === null ? $seat : null;
    }

    public function hasName(string $name): bool
    {
        return $this->seats->contains(fn (GameSeat $seat) => Str::lower($seat->name) === Str::lower($name));
    }

    /**
     * Get the level of every seat that a bot plays, for a person too.
     *
     * @return array<int, BotLevel> By seat.
     */
    public function botLevels(): array
    {
        return $this->seats
            ->mapWithKeys(fn (GameSeat $seat) => [$seat->seat => $seat->bot_level ?? ($seat->held_by_bot ? BotLevel::Normal : null)])
            ->filter()
            ->all();
    }

    /**
     * Find a room by its code however it is written, since codes are stored in capitals.
     */
    public function resolveRouteBinding($value, $field = null): ?Model
    {
        return parent::resolveRouteBinding($field === 'code' ? strtoupper((string) $value) : $value, $field);
    }

    /**
     * Whether people meet in the game. It then has time limits, jobs for the bots and broadcasts, also after it has started.
     */
    public function isRoom(): bool
    {
        return $this->code !== null;
    }

    /**
     * Whether a bot is to act in a room. It may be the turn of a person who took the seat back after the turn began.
     */
    public function isBotsTurn(): bool
    {
        return $this->isRoom() && $this->state?->activeSeat !== null && $this->deadline_at === null;
    }

    /**
     * Whether people can still join, leave and start the game.
     */
    public function isOpenRoom(): bool
    {
        return $this->status === GameStatus::Lobby
            && $this->updated_at?->gte(now()->subHours(self::ROOM_LIFETIME_HOURS));
    }

    /**
     * Change the room while no other request can. Nothing happens when it has been started, closed or deleted.
     *
     * @param  callable(self): void  $change  Gets the current room and stores the changes, with a new version.
     */
    public function changeRoom(callable $change): void
    {
        DB::transaction(function () use ($change) {
            $room = self::query()->lockForUpdate()->find($this->id);

            if ($room?->isOpenRoom()) {
                $change($room);
            }
        });
    }

    /**
     * Store a new state as the next version, with the events that led to it, and plan what happens next in a room. Call it
     * inside a transaction.
     */
    public function advance(Transition $transition): void
    {
        $activeSeat = $transition->state->activeSeat;
        $wasFinished = $this->status === GameStatus::Finished;
        $isSameTurn = $this->state !== null && $this->state->activeSeat === $activeSeat;

        $this->state = $transition->state;
        $this->status = $transition->state->phase === Phase::Finished ? GameStatus::Finished : GameStatus::Playing;

        if ($this->isRoom() && ! $isSameTurn) {
            $hasDeadline = $this->status === GameStatus::Playing && ! array_key_exists($activeSeat ?? -1, $this->botLevels());
            // Whole seconds, as the database stores it.
            $this->deadline_at = $hasDeadline ? now()->startOfSecond()->addSeconds(self::TURN_SECONDS) : null;
        }

        $this->version++;
        $this->save();

        if ($this->status === GameStatus::Finished && ! $wasFinished) {
            $this->recordResults();
        }

        $lastSequence = (int) $this->events()->max('sequence');

        $this->events()->createMany(array_map(fn (EngineEvent $event, int $index) => [
            'sequence' => $lastSequence + $index + 1,
            'version' => $this->version,
            'type' => $event->type,
            'public' => $event->public,
            'private' => $event->private,
        ], $transition->events, array_keys($transition->events)));

        if ($this->isBotsTurn()) {
            LetBotAct::dispatch($this->id, $this->version, now()->addMilliseconds(self::BOT_PAUSE_MILLISECONDS))->afterCommit();
        } elseif ($this->deadline_at !== null && ! $isSameTurn) {
            EndTurnAtDeadline::dispatch($this->id, $this->deadline_at)
                ->delay($this->deadline_at->addSeconds(self::GRACE_SECONDS))
                ->afterCommit();
        }
    }

    /**
     * Store the final result of every seat from the finished state, as finished when the game was last saved. A person
     * whose seat a bot holds at the end left early.
     */
    public function recordResults(): void
    {
        foreach (FinalScore::for(app(GameMap::class), $this->state) as $result) {
            $this->seats[$result->seat]->update([
                'score' => $result->score,
                'placement' => $result->placement,
                'trips_completed' => count($result->completedTripIds),
                'trips_missed' => count($result->missedTripIds),
                'longest_route' => $result->longestRoute->length,
                'cars_by_type' => $result->carsByType,
                'claimed_routes' => $result->routeIds,
                'left_early' => $this->seats[$result->seat]->held_by_bot,
                'finished_at' => $this->updated_at,
            ]);
        }
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => GameStatus::class,
            'deadline_at' => 'datetime',
        ];
    }

    /**
     * @return Attribute<GameState|null, GameState>
     */
    protected function state(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value === null ? null : GameState::fromArray(json_decode($value, true, flags: JSON_THROW_ON_ERROR)),
            set: fn (GameState $state) => json_encode($state->toArray(), JSON_THROW_ON_ERROR),
        );
    }
}
