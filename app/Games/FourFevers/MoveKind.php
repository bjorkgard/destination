<?php

namespace App\Games\FourFevers;

enum MoveKind: string
{
    case DriveOrFerry = 'drive-or-ferry';
    case DirectFlight = 'direct-flight';
    case CharterFlight = 'charter-flight';
    case ShuttleFlight = 'shuttle-flight';

    /** To a city where another pawn stands (R11.3). */
    case ToPawn = 'to-pawn';

    /** From a research station to any city, for any city card (R11.10). */
    case StationFlight = 'station-flight';

    /** With the event of that name (R10.4). */
    case Airlift = 'airlift';
}
