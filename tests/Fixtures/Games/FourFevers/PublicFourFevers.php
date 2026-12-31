<?php

namespace Tests\Fixtures\Games\FourFevers;

use App\Enums\GameStage;
use App\Games\FourFevers\FourFevers;

/**
 * Four Fevers as it is once released, so that a test can play it as a guest. The real manifest is beta.
 */
class PublicFourFevers extends FourFevers
{
    public function stage(): GameStage
    {
        return GameStage::Released;
    }
}
