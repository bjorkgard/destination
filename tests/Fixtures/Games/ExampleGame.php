<?php

namespace Tests\Fixtures\Games;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;

/**
 * A complete minimal manifest, the reference for a new game module.
 */
class ExampleGame implements GameManifest
{
    public function key(): string
    {
        return 'example-game';
    }

    public function slug(): string
    {
        return 'example-game';
    }

    public function name(): string
    {
        return 'Example Game';
    }

    public function description(): string
    {
        return 'Race your friends across a small example board.';
    }

    public function version(): string
    {
        return '1.0.0';
    }

    public function stage(): GameStage
    {
        return GameStage::Beta;
    }

    public function minPlayers(): int
    {
        return 2;
    }

    public function maxPlayers(): int
    {
        return 4;
    }

    public function avatars(): array
    {
        return [];
    }

    public function versionedPaths(): array
    {
        return [];
    }

    public function routesFile(): ?string
    {
        return null;
    }

    public function rules(): MatchRules
    {
        return app(RecordingRules::class);
    }
}
