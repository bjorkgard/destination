<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Enums\LightPhase;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\GameRegistry;
use App\Http\Controllers\Controller;
use App\Http\PublicPage;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class FrontPageController extends Controller
{
    /**
     * Show the front page of the game. The still of the city shows the light Göteborg has now. A signed ?still= is
     * map:stills asking for the bare scene, and a signed ?top=west,south,east,north for it seen straight down on that box.
     */
    public function show(Request $request, DestinationGoteborg $game, GameRegistry $registry): Response
    {
        $isSigned = $request->hasValidSignature();
        $description = $registry->description($game->key(), $game->description());

        return Inertia::render('destination-goteborg/pages/front', [
            'lightPhase' => LightPhase::at(now())->value,
            'still' => $isSigned ? LightPhase::tryFrom((string) $request->query('still'))?->value : null,
            'top' => $isSigned && $request->filled('top') ? array_map(floatval(...), explode(',', (string) $request->query('top'))) : null,
            'description' => $description,
            'minPlayers' => $game->minPlayers(),
            'maxPlayers' => $game->maxPlayers(),
            // Not version, which is Game Room's own on every page.
            'gameVersion' => $game->version(),
            // The text lies on dark navy over the city, whatever appearance the player chose.
            'pageAppearance' => 'dark',
        ])->withViewData(['og' => PublicPage::og($game->name(), $description)]);
    }
}
