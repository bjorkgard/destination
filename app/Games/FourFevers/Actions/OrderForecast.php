<?php

namespace App\Games\FourFevers\Actions;

/**
 * Lay the infection cards of a Forecast back on the deck.
 */
final readonly class OrderForecast implements Action
{
    /**
     * @param  list<string>  $cards  The first is turned first.
     */
    public function __construct(public array $cards) {}
}
