<?php

namespace Tests\Fixtures\Games;

use RuntimeException;

/**
 * A manifest that throws when its routes file is asked for.
 */
class UnroutableGame extends ConfigurableGame
{
    public function routesFile(): ?string
    {
        throw new RuntimeException('The routes file is not ready.');
    }
}
