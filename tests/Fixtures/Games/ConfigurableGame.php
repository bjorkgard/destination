<?php

namespace Tests\Fixtures\Games;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;

/**
 * A manifest whose values a test chooses. Bind an instance in the container to use other values than the defaults.
 */
class ConfigurableGame implements GameManifest
{
    /**
     * @param  array<string, string>  $avatars
     */
    public function __construct(
        public string $key = 'configurable-game',
        public string $slug = 'configurable-game',
        public string $name = 'Configurable Game',
        public string $description = 'A game whose values the test chooses.',
        public string $version = '1.0.0',
        public GameStage $stage = GameStage::Released,
        public int $minPlayers = 2,
        public int $maxPlayers = 4,
        public ?string $routesFile = null,
        public array $avatars = [],
    ) {}

    public function key(): string
    {
        return $this->key;
    }

    public function slug(): string
    {
        return $this->slug;
    }

    public function name(): string
    {
        return $this->name;
    }

    public function description(): string
    {
        return $this->description;
    }

    public function version(): string
    {
        return $this->version;
    }

    public function stage(): GameStage
    {
        return $this->stage;
    }

    public function minPlayers(): int
    {
        return $this->minPlayers;
    }

    public function maxPlayers(): int
    {
        return $this->maxPlayers;
    }

    public function avatars(): array
    {
        return $this->avatars;
    }

    public function versionedPaths(): array
    {
        return [];
    }

    public function routesFile(): ?string
    {
        return $this->routesFile;
    }

    public function rules(): MatchRules
    {
        return app(RecordingRules::class);
    }
}
