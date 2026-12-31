<?php

namespace Tests\Fixtures\Games;

use App\Enums\GameStage;
use App\Games\Contracts\ShowsProfileDetails;
use App\Models\GameSeat;
use Illuminate\Support\Collection;
use RuntimeException;

/**
 * A public second game with statistics of its own on the profile. Bind an instance in the container to let them fail.
 */
class PublicCounterGame extends CounterGame implements ShowsProfileDetails
{
    public const string KEY = 'public-counter-game';

    public function __construct(public bool $isFailing = false) {}

    public function key(): string
    {
        return self::KEY;
    }

    public function slug(): string
    {
        return 'public-counter';
    }

    public function name(): string
    {
        return 'Public Counter';
    }

    public function stage(): GameStage
    {
        return GameStage::Released;
    }

    public function routesFile(): ?string
    {
        return null;
    }

    public function profileDetails(Collection $seats): array
    {
        if ($this->isFailing) {
            throw new RuntimeException('The counts cannot be read.');
        }

        return [
            'scores' => $seats->pluck('score')->all(),
            'others' => $seats->map(fn (GameSeat $seat) => $seat->getAttribute('people'))->all(),
        ];
    }
}
