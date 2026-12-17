<?php

namespace Tests\Fixtures\Games;

use RuntimeException;

/**
 * A manifest that throws while it is read.
 */
class BrokenGame extends ConfigurableGame
{
    public function name(): string
    {
        throw new RuntimeException('The name is not ready.');
    }
}
