<?php

namespace App\Games\Contracts;

use App\Enums\GameStage;

/**
 * What a game module tells the platform about itself. The manifest is the source of truth; `games:sync` copies it into
 * the `board_games` table.
 */
interface GameManifest
{
    /**
     * The permanent key that matches and stats are stored by, in kebab-case.
     */
    public function key(): string;

    /**
     * The permanent slug of the module folders and avatar keys, in kebab-case.
     */
    public function slug(): string;

    public function name(): string;

    /**
     * One English sentence. Its Swedish text is in `lang/sv/games.php` under the game's key, never in `lang/sv.json`,
     * which every visitor gets. The lobby shows it, and falls back to this sentence.
     */
    public function description(): string;

    /**
     * The SemVer version `X.Y.Z`.
     */
    public function version(): string;

    /**
     * The stage of the game, which decides who may see and play it.
     */
    public function stage(): GameStage;

    public function minPlayers(): int;

    public function maxPlayers(): int;

    /**
     * The avatars the game contributes, at most 2: the English label by permanent key `<slug>/<name>`, in kebab-case. The
     * Swedish label is in `lang/sv/avatars.php` under the same key, never in `lang/sv.json`, which every visitor gets.
     *
     * @return array<string, string>
     */
    public function avatars(): array;

    /**
     * Repo-relative paths outside the module folders whose changes are changes to this game, so games:check-versions
     * asks for a version bump when they change. Each path is a file or folder that exists, with no leading `/`, no `..`
     * segment and no glob character, and no other game may own or declare it.
     *
     * @return list<string>
     */
    public function versionedPaths(): array;

    /**
     * The absolute path of the game's routes file. Null is for test fixtures only: a registered game has a front page.
     */
    public function routesFile(): ?string;

    /**
     * What the platform calls to act on the game's matches.
     */
    public function rules(): MatchRules;
}
