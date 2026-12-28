<?php

namespace App\Games\FourFevers\Actions;

/**
 * Answer the question that waits.
 */
final readonly class Answer implements Action
{
    public function __construct(public bool $isYes) {}
}
