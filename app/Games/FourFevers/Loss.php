<?php

namespace App\Games\FourFevers;

/**
 * Why the team lost (R1.3 to R1.5).
 */
enum Loss: string
{
    case Outbreaks = 'outbreaks';
    case Pieces = 'pieces';
    case PlayerCards = 'player-cards';
}
