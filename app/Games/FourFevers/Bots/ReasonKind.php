<?php

namespace App\Games\FourFevers\Bots;

/**
 * The values are stored with the events of a match.
 */
enum ReasonKind: string
{
    case Danger = 'danger';
    case Cure = 'cure';
    case Spare = 'spare';
    case Event = 'event';
    case NothingBetter = 'nothing-better';
}
