<?php

namespace App\Games\DestinationGoteborg;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\MatchRules;
use App\Games\Contracts\ShowsProfileDetails;
use App\Games\DestinationGoteborg\Actions\SummarizeProfile;
use Illuminate\Support\Collection;

/**
 * The manifest of Destination Göteborg, the reference implementation of a game module.
 */
class DestinationGoteborg implements GameManifest, ShowsProfileDetails
{
    public function key(): string
    {
        return 'destination-goteborg';
    }

    public function slug(): string
    {
        return 'destination-goteborg';
    }

    public function name(): string
    {
        return 'Destination Göteborg';
    }

    public function description(): string
    {
        return 'Claim tram and ferry lines across Göteborg and link the stations on your trips.';
    }

    public function version(): string
    {
        return '1.19.0';
    }

    public function stage(): GameStage
    {
        return GameStage::ClosedBeta;
    }

    /**
     * The people who play, so a solo game against bots counts as 1. It differs from Rules::MIN_SEATS (2) on purpose:
     * that counts the seats, bots included.
     */
    public function minPlayers(): int
    {
        return 1;
    }

    public function maxPlayers(): int
    {
        return 5;
    }

    public function avatars(): array
    {
        return [
            'destination-goteborg/herring-gull' => 'Herring gull',
            'destination-goteborg/crane' => 'Eriksbergskranen',
        ];
    }

    /**
     * The trip points and route data of the map, which decide matches (GameMap, AppServiceProvider).
     */
    public function versionedPaths(): array
    {
        return ['resources/maps/goteborg.json'];
    }

    public function routesFile(): ?string
    {
        return __DIR__.'/routes.php';
    }

    public function rules(): MatchRules
    {
        return app(DestinationGoteborgRules::class);
    }

    public function profileDetails(Collection $seats): array
    {
        return app(SummarizeProfile::class)->handle($seats);
    }
}
