<?php

namespace Tests\Fixtures\Games\DestinationGoteborg;

use App\Enums\GameStage;
use App\Games\DestinationGoteborg\DestinationGoteborg;

/**
 * Destination Göteborg as it is once released. The real manifest is in closed beta, and most tests play it as a guest.
 */
class PublicDestinationGoteborg extends DestinationGoteborg
{
    public function stage(): GameStage
    {
        return GameStage::Released;
    }
}
