<?php

namespace Database\Factories;

use App\Models\GameSeat;
use App\Models\SharedFlight;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SharedFlight>
 */
class SharedFlightFactory extends Factory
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
        ];
    }
}
