<?php

namespace App\Games\Contracts;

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
     * One English sentence. It is the `lang/sv.json` key, so it is translated where it is shown.
     */
    public function description(): string;

    /**
     * The SemVer version `X.Y.Z`.
     */
    public function version(): string;

    /**
     * Whether only users with beta access may see and play the game.
     */
    public function isBeta(): bool;

    public function minPlayers(): int;

    public function maxPlayers(): int;

    /**
     * The avatars the game contributes, as namespaced keys like `<slug>/<name>`.
     *
     * @return list<string>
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
     * The absolute path of the game's routes file, if it has one.
     */
    public function routesFile(): ?string;

    /**
     * What the platform calls to act on the game's matches.
     */
    public function rules(): MatchRules;
}
