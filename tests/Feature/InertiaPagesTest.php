<?php

use Illuminate\Support\Facades\File;

it('renders only pages that exist, with module pages under the module', function () {
    $problems = [];

    foreach ([...File::allFiles(app_path()), ...File::allFiles(base_path('routes'))] as $file) {
        $path = str_replace(base_path().'/', '', $file->getPathname());
        $source = $file->getContents();
        $names = preg_match_all('/Inertia::render\(\s*\'([^\']+)\'/', $source, $matches) ? $matches[1] : [];

        if (count($names) !== substr_count($source, 'Inertia::render(')) {
            $problems[] = "{$path} renders a page by a name that is not a plain string.";
        }

        foreach ($names as $name) {
            $isModulePage = str_starts_with($path, 'app/Games/DestinationGoteborg/') || str_starts_with($name, 'destination-goteborg/');
            $page = $isModulePage ? "resources/js/games/{$name}.tsx" : "resources/js/pages/{$name}.tsx";

            if ($isModulePage && ! str_starts_with($name, 'destination-goteborg/pages/')) {
                $problems[] = "{$path} renders {$name}, which does not start with destination-goteborg/pages/.";
            } elseif (! File::exists(base_path($page))) {
                $problems[] = "{$path} renders {$name}, but {$page} does not exist.";
            }
        }
    }

    expect($problems)->toBe([]);
});
