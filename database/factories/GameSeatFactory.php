<?php

namespace Database\Factories;

use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<GameSeat>
 */
class GameSeatFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'game_id' => Game::factory(),
            'seat' => 0,
            'name' => fake()->firstName(),
            'bot_level' => null,
        ];
    }
}
