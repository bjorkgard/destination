<?php

namespace Tests\Fixtures\Games\DestinationGoteborg;

use App\Games\DestinationGoteborg\DestinationGoteborg;

/**
 * Destination Göteborg as it is once released. The real manifest is beta, and most tests play it as a guest.
 */
class PublicDestinationGoteborg extends DestinationGoteborg
{
    public function isBeta(): bool
    {
        return false;
    }
}
