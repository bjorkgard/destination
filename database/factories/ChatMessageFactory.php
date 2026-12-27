<?php

namespace Database\Factories;

use App\Models\ChatMessage;
use App\Models\GameSeat;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ChatMessage>
 */
class ChatMessageFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'game_seat_id' => GameSeat::factory(),
            'game_id' => fn (array $attributes) => GameSeat::query()->whereKey($attributes['game_seat_id'])->value('game_id'),
            'text' => fake()->sentence(),
        ];
    }
}
