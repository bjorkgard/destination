<?php

namespace Tests\Fixtures\Games;

use RuntimeException;

/**
 * A manifest that throws while the container builds it.
 */
class UnbuildableGame extends ConfigurableGame
{
    public function __construct()
    {
        throw new RuntimeException('The manifest cannot be built.');
    }
}
