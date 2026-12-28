<?php

use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Vite;

/**
 * The page script that app.blade.php asks Vite for, read from the tags of a dev server.
 */
function pageEntryOf(string $component): string
{
    $hot = storage_path('framework/testing/page-entry.hot');
    File::ensureDirectoryExists(dirname($hot));
    File::put($hot, 'http://vite.test');
    Vite::useHotFile($hot);

    $html = view('app', ['page' => ['component' => $component, 'props' => ['games' => [], 'lightPhase' => 'day', 'name' => 'Game Room', 'auth' => ['user' => null], 'isReturningGuest' => false, 'playAddress' => '/lobby', 'scene' => File::json(base_path('tests/Fixtures/landing/scene.json'))], 'url' => '/', 'version' => '']])->render();
    File::delete($hot);

    preg_match('#http://vite\.test/(resources/js/(?:pages|games)/[^"]+\.tsx)#', $html, $match);

    return $match[1] ?? 'none';
}

it('loads the games entry for a page of any game module', function (string $component) {
    expect(pageEntryOf($component))->toBe("resources/js/games/{$component}.tsx");
})->with(['destination-goteborg/pages/rooms/show', 'counter-game/pages/play', 'game-2/pages/a/b']);

it('loads the pages entry for every other page', function (string $component) {
    expect(pageEntryOf($component))->toBe("resources/js/pages/{$component}.tsx");
})->with(['landing', 'settings/profile', 'auth/attach-games', 'Counter-Game/pages/play', 'counter-game/page/play', 'counter-game/pages']);

it('keeps platform pages out of the games entry shape', function () {
    expect(File::glob(resource_path('js/pages/*/pages'), GLOB_ONLYDIR))->toBe([]);
});
