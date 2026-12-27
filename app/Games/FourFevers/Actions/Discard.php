<?php

namespace App\Games\FourFevers\Actions;

/**
 * Discard one card from a hand that is over the limit.
 */
final readonly class Discard implements Action
{
    public function __construct(public string $card) {}
}
