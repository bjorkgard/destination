<?php

namespace App\Console\Commands;

use App\Games\Changelog;
use App\Games\Contracts\GameManifest;
use App\Games\GameFolder;
use App\Games\GameRegistry;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Console\ManuallyFailedException;
use Illuminate\Contracts\Process\ProcessResult;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use ReflectionClass;
use Symfony\Component\Console\Formatter\OutputFormatter;
use Symfony\Component\Console\Output\OutputInterface;
use Throwable;

/**
 * The version guard: a pull request that changes a game must raise the top version of the game's CHANGELOG.md. It only
 * reads the git repository. Exit 1 is a release-content failure; exit 2 a git, configuration, dirty-tree or unexpected
 * failure, which stops at the first error.
 */
#[Signature('games:check-versions {--base=origin/main : The git ref to compare with; CI passes HEAD^1}')]
#[Description('Check that every changed game bumps the version in its CHANGELOG.md (see docs/adding-a-game.md)')]
class CheckGameVersions extends Command
{
    private const string LINK = 'See docs/adding-a-game.md#ci-troubleshooting.';

    private const string READ_ONLY = 'The guard is read-only and safe to rerun.';

    /** The folders whose subfolders are game folders, named by the manifest's Folder or slug. */
    private const array ROOTS = [
        'app/Games' => 'folder',
        'tests/Feature/Games' => 'folder',
        'tests/Unit/Games' => 'folder',
        'resources/js/games' => 'slug',
        'resources/games' => 'slug',
    ];

    /** The one folder under the roots that belongs to the platform. */
    private const string PLATFORM_FOLDER = 'app/Games/Contracts';

    private const int MAX_PART = 999999999;

    /** @var list<array{class: string, name: string, folder: string, slug: string, paths: list<string>, file: string}> */
    private array $games = [];

    /** @var list<array{file: ?string, message: string}> */
    private array $failures = [];

    private string $running = 'no git command';

    private string $headId = '';

    public function handle(GameRegistry $registry): int
    {
        $this->failures = [];

        try {
            $this->check($registry);
        } catch (ManuallyFailedException $stop) {
            $this->reportFailures();
            $this->writeFailure(null, $stop->getMessage());

            return 2;
        } catch (Throwable $exception) {
            $this->reportFailures();
            $this->writeFailure(null, $this->failure('guard.crash', $exception::class, "{$exception->getMessage()} (running {$this->running})",
                'rerun with -v for the trace; report it if it persists'));

            if ($this->output->isVerbose()) {
                $this->output->getErrorStyle()->writeln(OutputFormatter::escape($exception->getTraceAsString()));
            }

            return 2;
        }

        $this->reportFailures();

        return $this->failures === [] ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Run the checks in their order: refs, ownership, dirty tree, whole tree, then the diff and each changed game.
     */
    private function check(GameRegistry $registry): void
    {
        $base = (string) $this->option('base');
        $verified = $this->runGit(['rev-parse', '--verify', '--end-of-options', "{$base}^{commit}"]);

        if ($verified->failed()) {
            $this->fail($this->failure('git.base-unresolved', $base, 'git rev-parse --verify found no commit'.$this->gitSaid($verified),
                'git fetch origin main, or pass --base=<ref>', readOnly: true));
        }

        $baseId = trim($verified->output());
        $this->headId = trim($this->git(['rev-parse', '--verify', '--end-of-options', 'HEAD^{commit}']));
        $this->games = $this->ownership($registry->manifests());
        $this->checkDirty();
        $this->checkWholeTree();

        $mergeBase = $this->mergeBase($base, $baseId);
        $touched = [];
        $unowned = [];

        foreach ($this->paths($this->git(['diff', '-z', '--name-only', '--no-renames', $mergeBase, $this->headId])) as $path) {
            $owner = $this->owner($path);

            if ($owner !== null) {
                $touched[$owner] ??= ['paths' => [], 'changelog' => false];

                if ($path === $this->changelogOf($this->games[$owner])) {
                    $touched[$owner]['changelog'] = true;
                } else {
                    $touched[$owner]['paths'][] = $path;
                }
            } elseif (($folder = $this->gameFolder($path)) !== null) {
                $unowned[$folder] = true;
            }
        }

        $deleted = $this->deletedModules(array_keys($unowned), $mergeBase);
        $baseChangelogs = $this->baseChangelogs($touched, $deleted, $mergeBase);
        $triggered = false;

        foreach ($touched as $index => $touch) {
            if (array_key_exists($index, $baseChangelogs)) {
                $triggered = $triggered || $touch['paths'] !== [];
                $this->checkGame($this->games[$index], $touch, $baseChangelogs[$index], $base, $mergeBase);
            }
        }

        if (! $triggered && $this->failures === []) {
            $this->line('No game changed.');
        }
    }

    /**
     * Map every manifest to its Folder, slug and declared paths, and refuse a registry where a path is not clearly owned.
     *
     * @param  list<GameManifest>  $manifests
     * @return list<array{class: string, name: string, folder: string, slug: string, paths: list<string>, file: string}>
     */
    private function ownership(array $manifests): array
    {
        $games = [];

        foreach ($manifests as $manifest) {
            $class = $manifest::class;
            $folder = GameFolder::of($class);

            if ($folder === null) {
                $this->fail($this->failure('module.unmapped', $class, 'the class has no Folder, a namespace segment after the last \Games\\',
                    'move the manifest into app/Games/<Folder>/'));
            }

            $games[] = [
                'class' => $class,
                'name' => $manifest->name(),
                'folder' => $folder,
                'slug' => $manifest->slug(),
                'paths' => $manifest->versionedPaths(),
                'file' => Str::after((string) (new ReflectionClass($manifest))->getFileName(), base_path().DIRECTORY_SEPARATOR),
            ];
        }

        foreach ($games as $index => $game) {
            foreach (array_slice($games, $index + 1) as $other) {
                foreach (['folder' => 'Folder', 'slug' => 'slug'] as $field => $label) {
                    if ($game[$field] === $other[$field]) {
                        $this->failAmbiguous("{$game['class']} and {$other['class']}", "both use the {$label} {$game[$field]}");
                    }
                }
            }
        }

        foreach ($games as $game) {
            foreach ($game['paths'] as $path) {
                $isPlain = array_intersect(explode('/', $path), ['', '.', '..']) === [] && strpbrk($path, '*?[\\') === false;
                $problem = match (true) {
                    ! $isPlain => 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash',
                    ! $this->exists($this->headId, $path) => 'does not exist on HEAD',
                    default => null,
                };

                if ($problem !== null) {
                    $this->fail($this->failure('module.bad-path', $game['class'], "the versionedPaths() entry \"{$path}\" {$problem}",
                        "fix the entry in {$game['file']}; deleting or renaming a declared file means updating versionedPaths() in the same pull "
                        .'request, plus its runtime readers (for goteborg.json: AppServiceProvider.php:26, SimulateGames.php:38)'));
                }
            }
        }

        foreach ($games as $index => $game) {
            foreach ($games as $otherIndex => $other) {
                foreach ($index === $otherIndex ? [] : $game['paths'] as $path) {
                    foreach ($this->foldersOf($other) as $folder) {
                        if ($this->overlaps($path, $folder)) {
                            $this->failAmbiguous("{$game['class']} and {$other['class']}", "the declared path {$path} overlaps the game folder {$folder}");
                        }
                    }

                    foreach ($otherIndex > $index ? $other['paths'] : [] as $otherPath) {
                        if ($this->overlaps($path, $otherPath)) {
                            $this->failAmbiguous("{$game['class']} and {$other['class']}", "the declared paths {$path} and {$otherPath} overlap");
                        }
                    }
                }
            }
        }

        return $games;
    }

    /**
     * Refuse uncommitted changes the guard would read: in a game's folders, its declared paths or config/games.php.
     */
    private function checkDirty(): void
    {
        $entries = explode("\0", $this->git(['status', '--porcelain=v1', '-z', '--untracked-files=all']));
        $blocking = [];

        for ($index = 0; $index < count($entries); $index++) {
            if (strlen($entries[$index]) < 4) {
                continue;
            }

            $status = substr($entries[$index], 0, 2);
            $paths = [substr($entries[$index], 3)];

            // A rename or copy is followed by the path it came from.
            if (strpbrk($status, 'RC') !== false) {
                $paths[] = $entries[++$index] ?? '';
            }

            foreach ($paths as $path) {
                if ($path === 'config/games.php' || $this->owner($path) !== null) {
                    $blocking[] = $path;
                }
            }
        }

        if ($blocking !== []) {
            $this->fail($this->failure('git.dirty', implode(', ', array_unique($blocking)), 'uncommitted changes under game paths or in config/games.php',
                'commit them, then rerun', readOnly: true));
        }
    }

    /**
     * Fail every game folder on HEAD that no registered manifest owns, whether or not the diff touched it.
     */
    private function checkWholeTree(): void
    {
        foreach (array_keys(self::ROOTS) as $root) {
            foreach ($this->paths($this->git(['ls-tree', '-d', '-z', '--name-only', $this->headId, '--', "{$root}/"])) as $folder) {
                if ($folder !== self::PLATFORM_FOLDER && $this->folderOwner($folder) === null) {
                    $this->addFailure($folder, $this->failure('module.orphan', $folder, 'no registered manifest owns this game folder',
                        'register the manifest, restore the CHANGELOG, or delete the whole module'));
                }
            }
        }
    }

    /**
     * Get the merge-base of the base and HEAD.
     */
    private function mergeBase(string $base, string $baseId): string
    {
        $result = $this->runGit(['merge-base', $baseId, $this->headId]);

        if ($result->failed()) {
            $this->failGit($result, 'git merge-base', $base, 'git.no-merge-base', 'git merge-base found no common commit with HEAD'.$this->gitSaid($result),
                'pass --base=<ref> that shares history');
        }

        return trim($result->output());
    }

    /**
     * Note every changed game folder that no manifest owns and that has no file left on HEAD, and give the deleted
     * modules among them: the app/Games/<Folder> folders whose CHANGELOG.md is in the merge-base.
     *
     * @param  list<string>  $folders
     * @return list<string>
     */
    private function deletedModules(array $folders, string $mergeBase): array
    {
        $modules = [];

        foreach ($folders as $folder) {
            // A folder with files left is an orphan, which the whole-tree check reports.
            if ($this->paths($this->git(['ls-tree', '-r', '-z', '--name-only', $this->headId, '--', "{$folder}/"])) !== []) {
                continue;
            }

            $this->line(OutputFormatter::escape("{$folder}: deleted, no files left on HEAD."));

            if (str_starts_with($folder, 'app/Games/') && $this->exists($mergeBase, "{$folder}/CHANGELOG.md")) {
                $modules[] = $folder;
            }
        }

        return $modules;
    }

    /**
     * Give each touched game with a CHANGELOG.md on HEAD the base path of its changelog: its own path in the merge-base,
     * the changelog of the module it renames, or null when it is new. A game without a changelog on HEAD fails.
     *
     * @param  array<int, array{paths: list<string>, changelog: bool}>  $touched
     * @param  list<string>  $deleted
     * @return array<int, string|null>
     */
    private function baseChangelogs(array $touched, array $deleted, string $mergeBase): array
    {
        $changelogs = [];
        $new = [];

        foreach ($touched as $index => $touch) {
            $changelog = $this->changelogOf($this->games[$index]);

            if (! $this->exists($this->headId, $changelog)) {
                $folder = "app/Games/{$this->games[$index]['folder']}";
                $this->addFailure($folder, $this->failure('module.orphan', $folder, 'CHANGELOG.md is missing while module files remain',
                    'register the manifest, restore the CHANGELOG, or delete the whole module'));

                continue;
            }

            $changelogs[$index] = $this->exists($mergeBase, $changelog) ? $changelog : null;

            if ($changelogs[$index] === null && $touch['paths'] !== []) {
                $new[] = $index;
            }
        }

        if ($deleted !== [] && $new !== [] && (count($deleted) > 1 || count($new) > 1)) {
            $this->failAmbiguous(implode(', ', $deleted).' -> '.implode(', ', array_map(fn (int $index) => "app/Games/{$this->games[$index]['folder']}", $new)),
                count($deleted).' deleted and '.count($new).' new modules in one diff');
        }

        if (count($deleted) === 1 && count($new) === 1) {
            $changelogs[$new[0]] = "{$deleted[0]}/CHANGELOG.md";
        }

        return $changelogs;
    }

    /**
     * Check the changelog of a changed game against its base, and print the game when it passes.
     *
     * @param  array{class: string, name: string, folder: string, slug: string, paths: list<string>, file: string}  $game
     * @param  array{paths: list<string>, changelog: bool}  $touch
     */
    private function checkGame(array $game, array $touch, ?string $basePath, string $base, string $mergeBase): void
    {
        $path = $this->changelogOf($game);
        $head = $this->show($this->headId, $path);
        $baseText = $basePath === null ? null : $this->show($mergeBase, $basePath);
        $baseVersion = $baseText === null ? 'new' : $this->topVersion($baseText);
        $headVersion = $this->topVersion($head);
        $failures = count($this->failures);

        if ($touch['paths'] !== []) {
            if ($baseVersion === null) {
                $this->addFailure($path, $this->failure('heading.malformed', $game['name'], "{$basePath} at {$base} (merge-base {$mergeBase}): the top "
                    .'heading is not ## [X.Y.Z]'.$this->versions(null, $headVersion), 'put a ## [X.Y.Z] heading on top'));
            }

            if ($headVersion === null) {
                $heading = Changelog::topHeading($head);
                $where = $heading === null ? "{$path}: there is no ## heading" : "{$path}:{$heading['line']}: the top heading is not ## [X.Y.Z]";
                $this->addFailure($path, $this->failure('heading.malformed', $game['name'], $where.$this->versions($baseVersion, null),
                    'put a ## [X.Y.Z] heading on top'));
            }

            if ($baseText !== null && $baseVersion !== null && $headVersion !== null && ! $this->isAbove($headVersion, $baseVersion)) {
                $changed = implode(', ', array_slice($touch['paths'], 0, 5)).(count($touch['paths']) > 5 ? ' and '.(count($touch['paths']) - 5).' more' : '');
                $this->addFailure($path, $this->failure('version.not-bumped', $game['name'],
                    "{$changed} changed, but {$path} has {$headVersion}, not above the base {$baseVersion}",
                    "add at least ## [{$this->nextVersion($baseVersion)}] - YYYY-MM-DD with notes on top, choosing major, minor or patch per rule 3 "
                    ."of .ai/rules/game-modules.md, and set version() in {$game['file']} to match"));
            }

            if ($headVersion !== null && ! $this->hasNotes($head)) {
                $this->addFailure($path, $this->failure('body.empty', $game['name'],
                    "the top section ## [{$headVersion}] of {$path} has no notes".$this->versions($baseVersion, $headVersion), 'add release notes'));
            }
        }

        if ($touch['changelog'] && $baseText !== null) {
            $missing = $this->missingVersions(Changelog::versions($baseText), Changelog::versions($head));

            if ($missing !== []) {
                $this->addFailure($path, $this->failure('heading.history-lost', $game['name'], "{$path} lost the released "
                    .implode(', ', array_map(fn (string $version) => "## [{$version}]", $missing)).$this->versions($baseVersion, $headVersion),
                    'restore the named headings in their order below the new heading'));
            }
        }

        if ($touch['paths'] !== [] && count($this->failures) === $failures) {
            $this->line(OutputFormatter::escape("{$game['name']}: changelog {$baseVersion} -> {$headVersion} ok"));
        }
    }

    /**
     * Get the base versions that head no longer has in the same order.
     *
     * @param  list<string>  $base
     * @param  list<string>  $head
     * @return list<string>
     */
    private function missingVersions(array $base, array $head): array
    {
        $missing = [];
        $from = 0;

        foreach ($base as $version) {
            $found = array_search($version, array_slice($head, $from), true);

            if ($found === false) {
                $missing[] = $version;
            } else {
                $from += $found + 1;
            }
        }

        return $missing;
    }

    /**
     * Get the version of the top `## [X.Y.Z]` heading, or null when the top heading is not one.
     */
    private function topVersion(string $contents): ?string
    {
        $heading = Changelog::topHeading($contents);

        return $heading !== null && preg_match('/\A## \[([^\]]*)\]/', $heading['text'], $match) && preg_match(SyncGames::VERSION_PATTERN, $match[1])
            ? $match[1]
            : null;
    }

    /**
     * Whether the top section has a line that is neither blank nor a Markdown heading (`#` to `######`, then a space or the line end).
     */
    private function hasNotes(string $contents): bool
    {
        $lines = preg_split('/\r\n|\n|\r/', $contents) ?: [];

        foreach (array_slice($lines, Changelog::topHeading($contents)['line'] ?? count($lines)) as $line) {
            if (str_starts_with($line, '## ')) {
                return false;
            }

            if (trim($line) !== '' && ! preg_match('/\A {0,3}#{1,6}(?:[ \t]|\z)/', $line)) {
                return true;
            }
        }

        return false;
    }

    private function isAbove(string $version, string $base): bool
    {
        return array_map(intval(...), explode('.', $version)) > array_map(intval(...), explode('.', $base));
    }

    /**
     * Get the next patch version, or the next minor or major when a part is at its highest value.
     */
    private function nextVersion(string $version): string
    {
        [$major, $minor, $patch] = array_map(intval(...), explode('.', $version));

        return match (true) {
            $patch < self::MAX_PART => "{$major}.{$minor}.".($patch + 1),
            $minor < self::MAX_PART => "{$major}.".($minor + 1).'.0',
            default => ($major + 1).'.0.0',
        };
    }

    /**
     * Describe the base and head versions that are known, like ` (base 1.1.0, head 1.2.0)`.
     */
    private function versions(?string $base, ?string $head): string
    {
        $known = array_filter(['base' => $base, 'head' => $head], fn (?string $version) => $version !== null);

        return $known === [] ? '' : ' ('.implode(', ', array_map(fn (string $side, string $version) => "{$side} {$version}", array_keys($known), $known)).')';
    }

    /**
     * Get the index of the registered game that owns the path, through its folders or its declared paths.
     */
    private function owner(string $path): ?int
    {
        $folder = $this->gameFolder($path);
        $owner = $folder === null ? null : $this->folderOwner($folder);

        if ($owner !== null) {
            return $owner;
        }

        foreach ($this->games as $index => $game) {
            foreach ($game['paths'] as $declared) {
                if ($path === $declared || str_starts_with($path, "{$declared}/")) {
                    return $index;
                }
            }
        }

        return null;
    }

    /**
     * Get the index of the registered game whose folder this is.
     */
    private function folderOwner(string $folder): ?int
    {
        foreach ($this->games as $index => $game) {
            if (in_array($folder, $this->foldersOf($game), true)) {
                return $index;
            }
        }

        return null;
    }

    /**
     * Get the game folder `<root>/<name>` the path lies in, or null for a platform path: a loose file in a root,
     * app/Games/Contracts/ or any path outside the roots.
     */
    private function gameFolder(string $path): ?string
    {
        foreach (array_keys(self::ROOTS) as $root) {
            $rest = Str::after($path, "{$root}/");

            if (str_starts_with($path, "{$root}/") && str_contains($rest, '/')) {
                $folder = $root.'/'.Str::before($rest, '/');

                return $folder === self::PLATFORM_FOLDER ? null : $folder;
            }
        }

        return null;
    }

    /**
     * @param  array{class: string, name: string, folder: string, slug: string, paths: list<string>, file: string}  $game
     * @return list<string>
     */
    private function foldersOf(array $game): array
    {
        return array_map(fn (string $root, string $by) => $root.'/'.$game[$by], array_keys(self::ROOTS), self::ROOTS);
    }

    /**
     * @param  array{class: string, name: string, folder: string, slug: string, paths: list<string>, file: string}  $game
     */
    private function changelogOf(array $game): string
    {
        return "app/Games/{$game['folder']}/CHANGELOG.md";
    }

    private function overlaps(string $path, string $other): bool
    {
        return $path === $other || str_starts_with($path, "{$other}/") || str_starts_with($other, "{$path}/");
    }

    /**
     * Whether the path exists at the commit. ls-tree exits 0 either way, so a failure is never read as absent.
     */
    private function exists(string $commit, string $path): bool
    {
        return $this->git(['ls-tree', '-z', '--name-only', $commit, '--', $path]) !== '';
    }

    /**
     * Get the contents of a file at a commit.
     */
    private function show(string $commit, string $path): string
    {
        $result = $this->runGit(['show', "{$commit}:{$path}"]);

        if ($result->failed()) {
            $this->failGit($result, 'git show', "{$commit}:{$path}", 'git.show-failed', 'git show failed'.$this->gitSaid($result), 'fix the named path or ref, then rerun');
        }

        return $result->output();
    }

    /**
     * Run a git call in the repository. It is read-only and takes no optional locks.
     *
     * @param  list<string>  $arguments
     */
    private function runGit(array $arguments): ProcessResult
    {
        $this->running = 'git '.implode(' ', $arguments);
        $result = Process::path((string) config('games.repository_path'))
            ->env(['GIT_OPTIONAL_LOCKS' => '0', 'GIT_LITERAL_PATHSPECS' => '1'])
            ->run(['git', ...$arguments]);
        $this->running = 'no git command';

        return $result;
    }

    /**
     * Run a git call that must succeed, and get its output.
     *
     * @param  list<string>  $arguments
     */
    private function git(array $arguments): string
    {
        $result = $this->runGit($arguments);

        if ($result->failed()) {
            $this->fail($this->failure('git.failed', 'git '.implode(' ', $arguments), "exited {$result->exitCode()}".$this->gitSaid($result),
                'fix the repository state, then rerun', readOnly: true));
        }

        return $result->output();
    }

    /**
     * Stop on a failed git call: `git.shallow` in a shallow clone, the given code otherwise.
     */
    private function failGit(ProcessResult $result, string $call, string $subject, string $code, string $problem, string $fix): never
    {
        if (trim($this->git(['rev-parse', '--is-shallow-repository'])) === 'true') {
            $this->fail($this->failure('git.shallow', $subject, "{$call} failed in a shallow clone".$this->gitSaid($result),
                'git fetch --unshallow locally; in CI, the checkout needs fetch-depth: 2', readOnly: true));
        }

        $this->fail($this->failure($code, $subject, $problem, $fix, readOnly: true));
    }

    private function failAmbiguous(string $subject, string $problem): never
    {
        $this->fail($this->failure('module.ambiguous', $subject, $problem,
            'give each game its own Folder, slug and paths; split a multi-module rename into separate pull requests'));
    }

    /**
     * Get git's first stderr line, like ` (fatal: ...)`, or nothing when it printed none.
     */
    private function gitSaid(ProcessResult $result): string
    {
        $line = Str::before(trim($result->errorOutput()), "\n");

        return $line === '' ? '' : " ({$line})";
    }

    /**
     * Split NUL-separated git output into paths.
     *
     * @return list<string>
     */
    private function paths(string $output): array
    {
        return array_values(array_filter(explode("\0", $output), fn (string $path) => $path !== ''));
    }

    /**
     * Build a failure in the form `[<code>] <subject>: <problem>. Fix: <fix>.`, followed by the troubleshooting link.
     */
    private function failure(string $code, string $subject, string $problem, string $fix, bool $readOnly = false): string
    {
        return "[{$code}] {$subject}: {$problem}. Fix: {$fix}.".($readOnly ? ' '.self::READ_ONLY : '').' '.self::LINK;
    }

    /**
     * Collect a release-content failure, annotated on the file when in GitHub Actions.
     */
    private function addFailure(string $file, string $message): void
    {
        $this->failures[] = ['file' => $file, 'message' => $message];
    }

    private function reportFailures(): void
    {
        foreach ($this->failures as $failure) {
            $this->writeFailure($failure['file'], $failure['message']);
        }
    }

    /**
     * Write a failure to stderr: escaped for the console, or as a raw GitHub annotation in GitHub Actions.
     */
    private function writeFailure(?string $file, string $message): void
    {
        $errors = $this->output->getErrorStyle();

        if (getenv('GITHUB_ACTIONS') !== 'true') {
            $errors->writeln(OutputFormatter::escape($message));

            return;
        }

        $property = $file === null ? '' : ' file='.$this->annotation($file, property: true);
        $errors->writeln("::error{$property}::{$this->annotation($message)}", OutputInterface::OUTPUT_RAW);
    }

    /**
     * Escape a value for a GitHub annotation; a property value also escapes its delimiters `:` and `,`.
     */
    private function annotation(string $value, bool $property = false): string
    {
        $escaped = strtr($value, ['%' => '%25', "\r" => '%0D', "\n" => '%0A'] + ($property ? [':' => '%3A', ',' => '%2C'] : []));

        return (string) preg_replace('/[\x00-\x1F\x7F]/', '', $escaped);
    }
}
