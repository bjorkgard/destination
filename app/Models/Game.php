<?php

namespace App\Models;

use App\Game\GameEvent as EngineEvent;
use App\Game\State\GameState;
use App\Game\Transition;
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

/**
 * @property string $id
 * @property int $map_version
 * @property string $seed
 * @property GameState $state
 * @property int $version
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, GameSeat> $seats
 * @property-read Collection<int, GameEvent> $events
 */
#[Fillable(['map_version', 'seed', 'state', 'version'])]
#[Hidden(['state', 'seed'])]
class Game extends Model
{
    /** @use HasFactory<GameFactory> */
    use HasFactory, HasUuids;

    public const int PERSON_SEAT = 0;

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
     * Store a new state as the next version, with the events that led to it. Call it inside a transaction.
     */
    public function advance(Transition $transition): void
    {
        $this->state = $transition->state;
        $this->version++;
        $this->save();

        $lastSequence = (int) $this->events()->max('sequence');

        $this->events()->createMany(array_map(fn (EngineEvent $event, int $index) => [
            'sequence' => $lastSequence + $index + 1,
            'version' => $this->version,
            'type' => $event->type,
            'public' => $event->public,
            'private' => $event->private,
        ], $transition->events, array_keys($transition->events)));
    }

    /**
     * @return Attribute<GameState, GameState>
     */
    protected function state(): Attribute
    {
        return Attribute::make(
            get: fn (string $value) => GameState::fromArray(json_decode($value, true, flags: JSON_THROW_ON_ERROR)),
            set: fn (GameState $state) => json_encode($state->toArray(), JSON_THROW_ON_ERROR),
        );
    }
}
