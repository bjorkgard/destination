<?php

namespace Database\Factories;

use App\Models\BoardGame;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<BoardGame>
 */
class BoardGameFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $key = fake()->unique()->slug(2);

        return [
            'key' => $key,
            'slug' => $key,
            'name' => fake()->words(2, true),
            'description' => fake()->sentence(),
            'version' => '1.0.0',
            'is_beta' => false,
        ];
    }

    /**
     * A game whose key has left the registry.
     */
    public function retired(): static
    {
        return $this->state(fn () => ['retired_at' => now()]);
    }
}
