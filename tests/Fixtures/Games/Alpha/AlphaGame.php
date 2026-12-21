<?php

namespace Tests\Fixtures\Games\Alpha;

use Illuminate\Support\Str;
use Tests\Fixtures\Games\ConfigurableGame;

/**
 * A manifest in a `Games\<Folder>` namespace, so games:check-versions maps it to the module folders of a temporary
 * repository. Its key and slug default to the lowercase Folder; the test chooses its declared versioned paths.
 */
class AlphaGame extends ConfigurableGame
{
    /**
     * @param  list<string>  $paths
     */
    public function __construct(?string $slug = null, public array $paths = [])
    {
        $slug ??= Str::lower(Str::beforeLast(class_basename(static::class), 'Game'));

        parent::__construct(key: $slug, slug: $slug, name: Str::headline($slug));
    }

    public function versionedPaths(): array
    {
        return $this->paths;
    }
}
