<?php

namespace App\Games\FourFevers;

/**
 * What happens next in the turn. In every phase but the first, the match waits until the active seat goes on (R13.1).
 * A seat over the hand limit must discard or play an event first, see GameState::seatOverHandLimit().
 */
enum Phase: string
{
    case Actions = 'actions';
    case Draw = 'draw';
    case Intensify = 'intensify';
    case SecondEpidemic = 'second-epidemic';
    case Spread = 'spread';
    case InfectionCard = 'infection-card';
}
