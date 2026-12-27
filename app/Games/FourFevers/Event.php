<?php

namespace App\Games\FourFevers;

/**
 * The five event cards. The value is the card in a hand, a deck or a discard pile.
 */
enum Event: string
{
    case Airlift = 'airlift';
    case Forecast = 'forecast';
    case GovernmentGrant = 'government-grant';
    case OneQuietNight = 'one-quiet-night';
    case ResilientPopulation = 'resilient-population';
}
