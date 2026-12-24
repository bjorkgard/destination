<?php

namespace App\Http\Controllers\Players;

use App\Actions\Players\SummarizeGames;
use App\Avatars\Avatars;
use App\Games\Contracts\ShowsProfileDetails;
use App\Games\GameRegistry;
use App\Http\Controllers\Controller;
use App\Models\BoardGame;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;
use Throwable;

class PlayerController extends Controller
{
    /**
     * Show the profile of the player who is logged in.
     */
    public function own(Request $request, SummarizeGames $summarizeGames, GameRegistry $registry, Avatars $avatars): Response
    {
        return $this->profile($request, $request->user(), true, $summarizeGames, $registry, $avatars);
    }

    /**
     * Show a public profile, kept from search engines. A private one is not found, except by its owner.
     */
    public function show(Request $request, string $handle, SummarizeGames $summarizeGames, GameRegistry $registry, Avatars $avatars): SymfonyResponse
    {
        $player = User::query()->where('handle_key', Str::lower($handle))->first();
        $isOwner = $player !== null && $request->user()?->is($player);

        abort_unless($player !== null && ($player->profile_is_public || $isOwner), 404);

        $response = $this->profile($request, $player, $isOwner, $summarizeGames, $registry, $avatars)->withViewData(['noindex' => true])->toResponse($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /**
     * Only what the public page may show: never the real name, the email, opponents or game IDs.
     */
    private function profile(Request $request, User $player, bool $isOwner, SummarizeGames $summarizeGames, GameRegistry $registry, Avatars $avatars): Response
    {
        ['summary' => $summary, 'points' => $points, 'shown' => $shown] = $summarizeGames->handle($player, $request->user(), $request->query('game'));

        return Inertia::render('players/show', [
            'player' => ['handle' => $player->handle, 'avatar' => $avatars->shownTo($player->avatar, $request->user())],
            'isOwner' => $isOwner,
            'isPublic' => $player->profile_is_public,
            'games' => $summary['games'],
            'selected' => $shown === null ? null : ['slug' => $shown['game']->slug, 'name' => $shown['game']->name],
            'statistics' => $summary['statistics'],
            'points' => $points,
            ...$this->details($registry, $shown),
        ]);
    }

    /**
     * Get the statistics that the game itself gives. A game that fails to is reported and never takes the page down.
     *
     * @param  array{game: BoardGame, seats: Collection<int, GameSeat>}|null  $shown  Null when no game is shown.
     * @return array{details: array<string, mixed>|null, detailsFailed: bool}
     */
    private function details(GameRegistry $registry, ?array $shown): array
    {
        if ($shown === null) {
            return ['details' => null, 'detailsFailed' => false];
        }

        try {
            $manifest = $registry->forKey($shown['game']->key);

            return ['details' => $manifest instanceof ShowsProfileDetails ? $manifest->profileDetails($shown['seats']) : null, 'detailsFailed' => false];
        } catch (Throwable $exception) {
            report($exception);

            return ['details' => null, 'detailsFailed' => true];
        }
    }
}
