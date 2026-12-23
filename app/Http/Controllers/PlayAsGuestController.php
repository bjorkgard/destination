<?php

namespace App\Http\Controllers;

use App\Games\GameRegistry;
use App\Models\BoardGame;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class PlayAsGuestController extends Controller
{
    /**
     * Go on to the games. IdentifyGuest, on the route, has made the visitor a guest. With one public game that can be
     * opened there is nothing to choose in the lobby, so a visitor who is not signed in goes to its front page.
     */
    public function __invoke(Request $request, GameRegistry $registry): RedirectResponse
    {
        $addresses = BoardGame::query()->visibleTo(null)->get()
            ->map(fn (BoardGame $game) => $registry->frontPage($game))
            ->whereNotNull();

        return $request->user() === null && $addresses->count() === 1
            ? redirect($addresses->sole())
            : to_route('lobby');
    }
}
