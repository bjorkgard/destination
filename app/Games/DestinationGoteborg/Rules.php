<?php

namespace App\Games\DestinationGoteborg;

/**
 * Every tunable number in the game.
 */
final class Rules
{
    public const int MIN_SEATS = 2;

    public const int MAX_SEATS = 5;

    public const int CARS = 45;

    public const int CARDS_PER_TYPE = 12;

    public const int TAXIS = 14;

    public const int STARTING_CARDS = 4;

    public const int FACE_UP_CARDS = 5;

    /** This many face-up taxis replace the row. */
    public const int FACE_UP_TAXI_LIMIT = 3;

    public const int TRIPS_OFFERED = 3;

    public const int STARTING_TRIPS_KEPT = 2;

    public const int DRAWN_TRIPS_KEPT = 1;

    /** Up to this many seats, claiming one parallel route closes the other. */
    public const int CLOSED_PARALLEL_SEATS = 3;

    /** Ending a turn with fewer cars than this starts the last round. */
    public const int LAST_ROUND_CARS = 3;

    public const int LONGEST_ROUTE_BONUS = 10;

    /** Points by route length. */
    public const array ROUTE_POINTS = [1 => 1, 2 => 2, 3 => 4, 4 => 7, 5 => 10, 6 => 15];
}
