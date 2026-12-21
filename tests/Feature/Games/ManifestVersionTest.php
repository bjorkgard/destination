<?php

use App\Console\Commands\SyncGames;
use App\Games\Changelog;
use App\Games\GameFolder;
use App\Games\GameRegistry;

it('keeps every manifest version equal to the top heading of its CHANGELOG.md', function () {
    $manifests = app(GameRegistry::class)->manifests();

    expect($manifests)->not->toBeEmpty();

    foreach ($manifests as $manifest) {
        $changelog = base_path('app/Games/'.GameFolder::of($manifest::class).'/CHANGELOG.md');
        $heading = Changelog::topHeading((string) file_get_contents($changelog));

        expect($manifest->version())->toMatch(SyncGames::VERSION_PATTERN)
            ->and($heading['text'] ?? null)->toStartWith("## [{$manifest->version()}]");
    }
});
