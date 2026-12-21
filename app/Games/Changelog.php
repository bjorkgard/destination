<?php

namespace App\Games;

use App\Console\Commands\SyncGames;

/**
 * Reads the headings of a game's CHANGELOG.md.
 */
class Changelog
{
    /**
     * Get the first line that starts with `## `, with its line number from 1.
     *
     * @return array{line: int, text: string}|null
     */
    public static function topHeading(string $contents): ?array
    {
        foreach (self::lines($contents) as $index => $line) {
            if (str_starts_with($line, '## ')) {
                return ['line' => $index + 1, 'text' => $line];
            }
        }

        return null;
    }

    /**
     * Get the version of every `## [X.Y.Z]` heading whose version is valid SemVer, in file order.
     *
     * @return list<string>
     */
    public static function versions(string $contents): array
    {
        $versions = [];

        foreach (self::lines($contents) as $line) {
            if (preg_match('/\A## \[([^\]]*)\]/', $line, $match) && preg_match(SyncGames::VERSION_PATTERN, $match[1])) {
                $versions[] = $match[1];
            }
        }

        return $versions;
    }

    /**
     * @return list<string>
     */
    private static function lines(string $contents): array
    {
        return preg_split('/\r\n|\n|\r/', $contents) ?: [];
    }
}
