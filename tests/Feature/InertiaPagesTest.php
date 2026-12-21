<?php

use App\Games\Contracts\GameManifest;
use App\Games\GameRegistry;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

it('renders only pages that exist, with module pages under the module', function () {
    $problems = [];
    // The slug of each registered game, by its PHP folder: app/Games/<Folder>/, the namespace segment after Games.
    $slugs = collect(app(GameRegistry::class)->manifests())->mapWithKeys(fn (GameManifest $manifest) => [
        'app/Games/'.Str::afterLast(Str::beforeLast($manifest::class, '\\'), '\\Games\\').'/' => $manifest->slug(),
    ]);

    foreach ([...File::allFiles(app_path()), ...File::allFiles(base_path('routes'))] as $file) {
        $path = str_replace(base_path().'/', '', $file->getPathname());
        $source = $file->getContents();
        $names = preg_match_all('/Inertia::render\(\s*\'([^\']+)\'/', $source, $matches) ? $matches[1] : [];

        if (count($names) !== substr_count($source, 'Inertia::render(')) {
            $problems[] = "{$path} renders a page by a name that is not a plain string.";
        }

        foreach ($names as $name) {
            $slug = $slugs->first(fn (string $slug, string $folder) => str_starts_with($path, $folder) || str_starts_with($name, "{$slug}/"));
            $page = $slug !== null ? "resources/js/games/{$name}.tsx" : "resources/js/pages/{$name}.tsx";

            if ($slug !== null && ! str_starts_with($name, "{$slug}/pages/")) {
                $problems[] = "{$path} renders {$name}, which does not start with {$slug}/pages/.";
            } elseif (! File::exists(base_path($page))) {
                $problems[] = "{$path} renders {$name}, but {$page} does not exist.";
            }
        }
    }

    expect($problems)->toBe([]);
});
