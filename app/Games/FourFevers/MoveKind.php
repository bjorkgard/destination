<?php

namespace App\Games\FourFevers;

enum MoveKind: string
{
    case DriveOrFerry = 'drive-or-ferry';
    case DirectFlight = 'direct-flight';
    case CharterFlight = 'charter-flight';
    case ShuttleFlight = 'shuttle-flight';
}
