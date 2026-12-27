<?php

namespace App\Http\Controllers\Games;

use App\Actions\Players\AttachGuestGames;
use App\Enums\GameStatus;
use App\Games\GameRegistry;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Requests\Games\StoreAttachGamesRequest;
use App\Models\GameSeat;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Inertia\Inertia;
use Inertia\Response;

class AttachGamesController extends Controller
{
    /**
     * Ask which guest games of this browser to attach to the account, after the handle is chosen. With nothing to ask,
     * go on to the page that was asked for.
     */
    public function create(Request $request, AttachGuestGames $attachGuestGames, GameRegistry $registry): Response|RedirectResponse
    {
        if ($request->user()->handle === null) {
            return to_route('handle.create');
        }

        $seats = $attachGuestGames->offered($request->user(), IdentifyGuest::hash($request))
            ->with(['game' => fn ($games) => $games->withCount('seats')])
            ->get()
            ->sortByDesc('game.created_at');

        if ($seats->isEmpty()) {
            return redirect()->intended(route('lobby', absolute: false));
        }

        return Inertia::render('auth/attach-games', [
            'games' => $seats->values()->map(function (GameSeat $seat) use ($registry) {
                $isShared = $registry->hasSharedResult($seat->game->board_game_key);

                return [
                    'id' => $seat->game_id,
                    'date' => $seat->game->created_at?->translatedFormat('j F Y'),
                    // A guest's solo seat is named for the reader.
                    'name' => $seat->name === 'You' ? __('you') : $seat->name,
                    'players' => $seat->game->seats_count,
                    'placement' => $isShared ? null : $seat->placement,
                    // Null for a ranked game, without a result yet, and for someone who left early: that never counts as a win.
                    'hasWon' => $isShared && $seat->placement !== null && ! $seat->left_early ? $seat->placement === 1 : null,
                    'isFinished' => $seat->game->status === GameStatus::Finished,
                ];
            }),
        ]);
    }

    /**
     * Attach the chosen games and decline the others, then go on to the page that was asked for.
     */
    public function store(StoreAttachGamesRequest $request, AttachGuestGames $attachGuestGames): RedirectResponse
    {
        $guestHash = IdentifyGuest::hash($request);
        $skipped = $attachGuestGames->handle($request->user(), $guestHash, $request->gameIds(), $request->listedGameIds());

        if (GameSeat::query()->where('guest_hash', $guestHash)->doesntExist()) {
            // The browser gets a new token at its next game request. Unticked games keep the old one, so they stay playable.
            Cookie::expire(IdentifyGuest::COOKIE);
        }

        if ($skipped > 0) {
            Inertia::flash('toast', ['type' => 'warning', 'message' => trans_choice('{1} One game could not be attached.|[2,*] :count games could not be attached.', $skipped)]);
        }

        return redirect()->intended(route('lobby', absolute: false));
    }
}
