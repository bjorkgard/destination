<?php

namespace App\Games\Contracts;

use App\Models\GameSeat;
use Illuminate\Support\Collection;

/**
 * What a manifest also implements when its game has statistics of its own on the player profile, next to the wins and
 * points that the platform counts for every game.
 */
interface ShowsProfileDetails
{
    /**
     * Get the game's own statistics of one player.
     *
     * The result goes to a public page. It holds plain arrays only: no closures, models or Inertia props. It never holds
     * names of others, email addresses, game IDs or seat IDs. When it throws, the profile is shown without it.
     *
     * @param  Collection<int, GameSeat>  $seats  The player's finished seats of this game, oldest first. Each has `people`, the number of other people who sat in it.
     * @return array<string, mixed>
     */
    public function profileDetails(Collection $seats): array;
}
