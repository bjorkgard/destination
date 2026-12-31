<?php

namespace Tests\Fixtures\Games\TicTacToe;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;

/**
 * The manifest of the quickstart module in docs/adding-a-game.md, in a test namespace.
 */
class TicTacToe implements GameManifest
{
    public function key(): string
    {
        return 'tic-tac-toe';
    }

    public function slug(): string
    {
        return 'tic-tac-toe';
    }

    public function name(): string
    {
        return 'Tic-Tac-Toe';
    }

    public function description(): string
    {
        return 'Get three marks in a row before your friend does.';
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
        return 2;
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
        return app(TicTacToeRules::class);
    }
}
