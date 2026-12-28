<?php

namespace App\Games\FourFevers\Actions;

use App\Games\FourFevers\Fever;

final readonly class Treat implements Action
{
    public function __construct(public Fever $fever) {}
}
