<?php

namespace App\Enums;

/**
 * How far a game has come, and so who may see and play it.
 */
enum GameStage: string
{
    /** Only admins. */
    case ClosedBeta = 'closed-beta';

    /** Only users with beta access. */
    case Beta = 'beta';

    /** Everyone. */
    case Released = 'released';
}
