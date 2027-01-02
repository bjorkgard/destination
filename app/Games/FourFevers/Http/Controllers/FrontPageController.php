<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\FourFevers;
use App\Games\GameRegistry;
use App\Http\Controllers\Controller;
use App\Http\PublicPage;
use Inertia\Inertia;
use Inertia\Response;

class FrontPageController extends Controller
{
    /**
     * Show the front page of the game.
     */
    public function show(FourFevers $game, GameRegistry $registry): Response
    {
        $description = $registry->description($game->key(), $game->description());

        return Inertia::render('four-fevers/pages/front', [
            'pictures' => MapPictureController::frontAddresses(),
            'description' => $description,
            'minPlayers' => $game->minPlayers(),
            'maxPlayers' => $game->maxPlayers(),
            // Not version, which is Game Room's own on every page.
            'gameVersion' => $game->version(),
            // The picture is of a dark table under a lamp, whatever appearance the player chose.
            'pageAppearance' => 'dark',
        ])->withViewData(['og' => PublicPage::og($game->name(), $description, [
            'image' => MapPictureController::address('front-wide-1280.webp'),
            'width' => 1280,
            'height' => 720,
        ])]);
    }
}
