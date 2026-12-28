<?php

namespace App\Games\FourFevers\Map;

use Attribute;
use Illuminate\Contracts\Container\Container;
use Illuminate\Contracts\Container\ContextualAttribute;

/**
 * Gives a parameter the map that is played on, when the container fills it in.
 */
#[Attribute(Attribute::TARGET_PARAMETER)]
final class WorldMap implements ContextualAttribute
{
    /** Raise it when the cities or the links change. Each match keeps the one it started with. */
    public const int VERSION = 1;

    public static function resolve(self $attribute, Container $container): CityMap
    {
        return CityMap::fromFile(resource_path('games/four-fevers/map.json'));
    }
}
