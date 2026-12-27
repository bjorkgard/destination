<?php

namespace App\Games\FourFevers\Map;

/**
 * The kind of a link only decides how it is drawn.
 */
enum LinkKind: string
{
    case Land = 'land';
    case Sea = 'sea';
}
