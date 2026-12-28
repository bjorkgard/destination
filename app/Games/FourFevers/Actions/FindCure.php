<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Fever;

final readonly class FindCure implements Action
{
    /** @var list<string> */
    public array $cards;

    /**
     * @param  list<string>  $cards  The cards that pay, in any order. They are sorted, so that two actions with the same cards are equal.
     */
    public function __construct(
        public Fever $fever,
        array $cards,
    ) {
        sort($cards);

        $this->cards = $cards;
    }
}
