<?php

namespace Database\Factories;

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Rules;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Database\Eloquent\Factories\Sequence;

/**
 * @extends Factory<Game>
 */
class GameFactory extends Factory
{
    /**
     * Define the model's default state: a new game where every seat still chooses starting trips.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'board_game_key' => app(DestinationGoteborg::class)->key(),
            'board_game_version' => app(DestinationGoteborg::class)->version(),
            'map_version' => app(GameMap::class)->version,
            'seed' => bin2hex(random_bytes(32)),
            'state' => fn (array $attributes) => app(Engine::class)->start(Rules::MIN_SEATS, $attributes['seed'])->state->toArray(),
            'version' => 1,
        ];
    }

    /**
     * Seat a person and the given bots.
     */
    public function withBots(BotLevel ...$levels): static
    {
        $seats = GameSeat::factory()->count(count($levels) + 1)->sequence(fn (Sequence $sequence) => [
            'seat' => $sequence->index,
            'bot_level' => [null, ...array_values($levels)][$sequence->index],
        ]);

        return $this->has($seats, 'seats')->state(fn (array $attributes) => [
            'state' => app(Engine::class)->start(count($levels) + 1, $attributes['seed'])->state->toArray(),
        ]);
    }
}
