<?php

namespace App\Games\DestinationGoteborg;

enum VehicleType: string
{
    case Line1 = '1';
    case Line2 = '2';
    case Line3 = '3';
    case Line4 = '4';
    case Line5 = '5';
    case Line8 = '8';
    case Ferry = 'ferry';
    case Bike = 'bike';
    case Taxi = 'taxi';

    /**
     * Every type a route can have. Taxis are jokers and never a route type.
     *
     * @return array<int, self>
     */
    public static function routeTypes(): array
    {
        return array_filter(self::cases(), fn (self $type) => $type !== self::Taxi);
    }
}
