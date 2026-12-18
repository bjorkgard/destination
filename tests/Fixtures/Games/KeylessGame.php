<?php

namespace Tests\Fixtures\Games;

use RuntimeException;

/**
 * A manifest that throws when its key is read.
 */
class KeylessGame extends ConfigurableGame
{
    public function key(): string
    {
        throw new RuntimeException('The key is not ready.');
    }
}
