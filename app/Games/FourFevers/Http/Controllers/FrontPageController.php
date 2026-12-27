<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Games\FourFevers\FourFevers;
use App\Games\GameRegistry;
use App\Http\Controllers\Controller;
use Inertia\Inertia;
use Inertia\Response;

class FrontPageController extends Controller
{
    /**
     * Show the front page of the game.
     */
    public function show(FourFevers $game, GameRegistry $registry): Response
    {
        return Inertia::render('four-fevers/pages/front', [
            'description' => $registry->description($game->key(), $game->description()),
            // Not version, which is Game Room's own on every page.
            'gameVersion' => $game->version(),
        ]);
    }
}
