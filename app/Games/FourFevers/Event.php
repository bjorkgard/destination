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

    /**
     * Get the events among the cards, in the same order.
     *
     * @param  list<string>  $cards
     * @return list<self>
     */
    public static function among(array $cards): array
    {
        return array_values(array_filter(array_map(self::tryFrom(...), $cards)));
    }
}
