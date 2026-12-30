<?php

namespace App\Models;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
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
 * @property array<string, mixed>|null $state Null until the game starts, unless the game keeps what was chosen in the room there. Only the game of the match reads and writes it.
 * @property int $version
 * @property CarbonImmutable|null $deadline_at When the time of the people who are to act is up. Null when a bot is to act, and always without a code.
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, GameSeat> $seats
 * @property-read Collection<int, GameEvent> $events
 * @property-read Collection<int, ChatMessage> $chatMessages
 */
#[Fillable(['board_game_key', 'code', 'status', 'map_version', 'seed', 'state', 'version'])]
#[Hidden(['state', 'seed'])]
class Game extends Model
{
    /** @use HasFactory<GameFactory> */
    use HasFactory, HasUuids;

    public const int ROOM_LIFETIME_HOURS = 2;

    /** How long the chat stays open, and its messages stored, after the match ends. */
    public const int CHAT_HOURS = 24;

    protected static function booted(): void
    {
        static::updated(function (Game $game) {
            if ($game->isRoom() && $game->wasChanged('version')) {
                GameChanged::dispatch($game->id, $game->board_game_key, $game->version);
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
     * @return HasMany<ChatMessage, $this>
     */
    public function chatMessages(): HasMany
    {
        return $this->hasMany(ChatMessage::class);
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
     * The state as the game stored it. Assigning anything but an array or null throws, so a game object is never saved in
     * a shape no game reads.
     *
     * @return Attribute<array<string, mixed>|null, array<string, mixed>|null>
     */
    protected function state(): Attribute
    {
        return Attribute::make(
            get: fn (?string $value) => $value === null ? null : json_decode($value, true, flags: JSON_THROW_ON_ERROR),
            set: fn (?array $state) => $state === null ? null : json_encode($state, JSON_THROW_ON_ERROR),
        );
    }
}
