<?php

namespace Tests\Fixtures\Games;

use App\Enums\GameStage;
use App\Enums\GameStatus;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;
use App\Models\Game;
use Illuminate\Support\Str;

/**
 * A second game whose state is a plain counter, with no phase, seats, deck or trips. Bind a CounterRules instance in
 * the container to read the calls.
 */
class CounterGame implements GameManifest
{
    public const string KEY = 'counter-game';

    /**
     * Create a room of the game with two people in it, counting from 0 once it has started.
     *
     * @param  array<string, mixed>  $attributes
     */
    public static function createMatch(GameStatus $status, array $attributes = []): Game
    {
        $game = Game::query()->forceCreate([
            'board_game_key' => self::KEY,
            'code' => Str::upper(Str::random(6)),
            'status' => $status,
            'map_version' => 1,
            'state' => $status === GameStatus::Lobby ? null : ['count' => 0],
            'version' => 1,
            ...$attributes,
        ]);
        $game->seats()->createMany([['seat' => 0, 'name' => 'Anna'], ['seat' => 1, 'name' => 'Bo']]);

        return $game;
    }

    public function key(): string
    {
        return self::KEY;
    }

    public function slug(): string
    {
        return 'counter-game';
    }

    public function name(): string
    {
        return 'Counter Game';
    }

    public function description(): string
    {
        return 'Count together, one turn at a time.';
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
        return __DIR__.'/Counter/routes.php';
    }

    public function rules(): MatchRules
    {
        return app(CounterRules::class);
    }
}
