<?php

namespace App\Http\Controllers;

use App\Actions\Players\OpenMatches;
use App\Actions\Players\SummarizeGames;
use App\Games\GameRegistry;
use App\Http\Middleware\IdentifyGuest;
use App\Models\BoardGame;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Lang;
use Inertia\Inertia;
use Inertia\Response;

/**
 * @phpstan-import-type Tally from SummarizeGames
 * @phpstan-import-type Statistics from SummarizeGames
 * @phpstan-import-type PlayedGame from SummarizeGames
 */
class LobbyController extends Controller
{
    /**
     * Show the games that the visitor may see, with the matches they have not finished and their own results: those of
     * the account, or else of this browser. It only reads the guest cookie, so a visit makes nobody a guest and keeps
     * nobody one for longer.
     */
    public function __invoke(Request $request, SummarizeGames $summarizeGames, OpenMatches $openMatches, GameRegistry $registry): Response
    {
        $viewer = $request->user();
        $guestHash = IdentifyGuest::hashOfCookie($request);
        $player = $viewer ?? $guestHash;
        // shortcut: it loads every finished seat of the player, tested with 1,000. Sum them in SQL when the speed test in
        // LobbyTest gets near its limit.
        $summary = $player === null ? null : $summarizeGames->handle($player, $viewer)['summary'];
        $lastPlayed = array_column($summary['games'] ?? [], 'lastPlayed', 'slug');
        $games = BoardGame::query()->visibleTo($viewer)->orderBy('id')->get();
        $matches = $openMatches->handle($games, $viewer, $guestHash);

        return Inertia::render('lobby', [
            'games' => $games->map(fn (BoardGame $game) => [
                'slug' => $game->slug,
                'name' => $game->name,
                'description' => $this->description($game),
                'version' => $game->version,
                'isBeta' => $game->is_beta,
                'lastPlayed' => $lastPlayed[$game->slug] ?? null,
                'address' => $registry->frontPage($game),
                'openMatches' => $matches[$game->slug],
            ]),
            'statistics' => $summary === null ? null : $this->statistics($summary),
        ]);
    }

    /**
     * Get the results per split, and of each played game with the one played latest first. Null without finished games.
     *
     * @param  array{games: list<PlayedGame>, statistics: array{people: Statistics, bots: Statistics}}  $summary
     * @return array{people: Tally, bots: Tally, played: non-empty-list<array{slug: string, name: string, people: Tally, bots: Tally}>}|null
     */
    private function statistics(array $summary): ?array
    {
        ['games' => $played, 'statistics' => ['people' => $people, 'bots' => $bots]] = $summary;

        return $played === [] ? null : [
            'people' => ['games' => $people['games'], 'wins' => $people['wins']],
            'bots' => ['games' => $bots['games'], 'wins' => $bots['wins']],
            'played' => array_map(fn (array $game) => [
                'slug' => $game['slug'],
                'name' => $game['name'],
                'people' => $game['people'],
                'bots' => $game['bots'],
            ], $played),
        ];
    }

    /**
     * Get the text of lang/<locale>/games.php in the visitor's own language, or else the English sentence.
     */
    private function description(BoardGame $game): string
    {
        $key = "games.{$game->key}";

        return Lang::has($key, fallback: false) ? Lang::string($key) : $game->description;
    }
}
