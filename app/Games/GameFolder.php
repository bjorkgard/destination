<?php

namespace App\Games;

use Illuminate\Support\Str;

/**
 * The module Folder of a manifest class: the namespace segment right after the last `\Games\`, so the manifest of
 * `app/Games/<Folder>/` has Folder `<Folder>`. The class name itself never counts.
 */
class GameFolder
{
    /**
     * Get the Folder of the manifest class, or null when it has none.
     */
    public static function of(string $manifestClass): ?string
    {
        if (! str_contains($manifestClass, '\\Games\\')) {
            return null;
        }

        $segments = explode('\\', Str::afterLast($manifestClass, '\\Games\\'));

        return count($segments) > 1 && $segments[0] !== '' ? $segments[0] : null;
    }
}
