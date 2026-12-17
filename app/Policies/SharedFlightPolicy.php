<?php

namespace App\Policies;

use App\Models\SharedFlight;
use App\Models\User;

class SharedFlightPolicy
{
    /**
     * Only the player whose seat it is may delete the link.
     */
    public function delete(User $user, SharedFlight $flight): bool
    {
        return $flight->seat->user_id === $user->id;
    }
}
