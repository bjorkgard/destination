<?php

namespace Database\Factories;

use App\Models\ReleasedHandle;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ReleasedHandle>
 */
class ReleasedHandleFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'key' => ReleasedHandle::keyFor(fake()->unique()->userName()),
            'user_id' => User::factory(),
        ];
    }
}
