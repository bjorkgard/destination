<?php

namespace App\Games\FourFevers;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;
use App\Games\Contracts\SharesResult;

/**
 * The manifest of Four Fevers, a co-op game: the team wins or loses together.
 */
class FourFevers implements GameManifest, SharesResult
{
    public function key(): string
    {
        return 'four-fevers';
    }

    public function slug(): string
    {
        return 'four-fevers';
    }

    public function name(): string
    {
        return 'Four Fevers';
    }

    public function description(): string
    {
        return 'Hold back four diseases together. The whole team wins or loses against the game.';
    }

    public function version(): string
    {
        return '1.20.0';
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
        return __DIR__.'/routes.php';
    }

    public function rules(): MatchRules
    {
        return app(FourFeversRules::class);
    }
}
