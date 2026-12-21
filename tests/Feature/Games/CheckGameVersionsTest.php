<?php

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Str;
use Symfony\Component\Console\Output\BufferedOutput;
use Symfony\Component\Console\Output\ConsoleOutputInterface;
use Symfony\Component\Console\Output\ConsoleSectionOutput;
use Symfony\Component\Console\Output\OutputInterface;
use Tests\Fixtures\Games\Alpha\AlphaGame;
use Tests\Fixtures\Games\Alpha\AlphaTwinGame;
use Tests\Fixtures\Games\Beta\BetaGame;
use Tests\Fixtures\Games\ExampleGame;
use Tests\Fixtures\Games\Gamma\GammaGame;
use Tests\Fixtures\Games\TicTacToe\TicTacToe;

/*
 * games:check-versions runs against throwaway git repositories in a temporary folder. The manifests are fixtures in
 * `Tests\Fixtures\Games\<Folder>\` namespaces; the repository holds only their folders, with placeholder files.
 */

const GUIDE_LINK = 'See docs/adding-a-game.md#ci-troubleshooting.';

/**
 * Run git in the repository, with no global or system config, and give its trimmed output.
 */
function git(string $dir, string ...$arguments): string
{
    return trim(Process::path($dir)
        ->env(['GIT_CONFIG_GLOBAL' => '/dev/null', 'GIT_CONFIG_NOSYSTEM' => '1'])
        ->run(['git', '-c', 'user.name=test', '-c', 'user.email=test@example.test', '-c', 'commit.gpgsign=false', ...$arguments])
        ->throw()
        ->output());
}

/**
 * Create an empty folder that is deleted after the test.
 */
function tempFolder(): string
{
    $dir = sys_get_temp_dir().'/check-versions-'.Str::random(10);
    File::ensureDirectoryExists($dir);
    $GLOBALS['checkVersionsFolders'][] = $dir;

    return $dir;
}

/**
 * The repository the guard reads.
 */
function repo(): string
{
    return config('games.repository_path');
}

/**
 * Write files in the repository; a null content deletes the file.
 *
 * @param  array<string, string|null>  $files
 */
function put(array $files): void
{
    foreach ($files as $path => $contents) {
        if ($contents === null) {
            File::delete(repo().'/'.$path);

            continue;
        }

        File::ensureDirectoryExists(dirname(repo().'/'.$path));
        file_put_contents(repo().'/'.$path, $contents);
    }
}

function commit(string $message = 'change'): void
{
    git(repo(), 'add', '-A');
    git(repo(), 'commit', '-q', '--allow-empty', '-m', $message);
}

/**
 * A changelog with a section, with notes, for each version, the top one first.
 */
function changelog(string ...$versions): string
{
    return "# Changelog\n\n".implode("\n", array_map(fn (string $version) => "## [{$version}] - 2026-12-19\n\n- Notes for {$version}.\n", $versions));
}

/**
 * Put a section without notes on top of a changelog.
 */
function withEmptyTop(string $changelog, string $version): string
{
    return Str::replaceFirst("\n## ", "\n## [{$version}] - 2026-12-20\n\n### Added\n\n## ", $changelog);
}

/**
 * A repository whose main branch holds the Alpha (1.1.0) and Beta (2.0.0) modules and some platform files, checked
 * out on a new branch `feature`.
 */
function moduleRepo(?string $alphaChangelog = null): string
{
    $dir = tempFolder();
    git($dir, 'init', '-q', '-b', 'main');
    config(['games.repository_path' => $dir]);

    put([
        'config/games.php' => "<?php // alpha, beta\n",
        'app/Games/GameRegistry.php' => "<?php\n",
        'app/Games/Contracts/GameManifest.php' => "<?php\n",
        'tests/Feature/Games/ModuleBoundaryTest.php' => "<?php\n",
        'app/Games/Alpha/AlphaGame.php' => "<?php\n",
        'app/Games/Alpha/Rules.php' => "<?php\n",
        'app/Games/Alpha/CHANGELOG.md' => $alphaChangelog ?? changelog('1.1.0', '1.0.0'),
        'resources/js/games/alpha/pages/play.tsx' => "export {};\n",
        'tests/Feature/Games/Alpha/PlayTest.php' => "<?php\n",
        'app/Games/Beta/BetaGame.php' => "<?php\n",
        'app/Games/Beta/CHANGELOG.md' => changelog('2.0.0'),
        'resources/maps/a.json' => "{}\n",
    ]);
    commit('base');
    git($dir, 'checkout', '-q', '-b', 'feature');

    return $dir;
}

/**
 * Run the guard and give its exit code, stdout and stderr apart.
 *
 * @param  array<string, mixed>  $options
 * @return array{exit: int, stdout: string, stderr: string}
 */
function checkVersions(array $options = ['--base' => 'main']): array
{
    $errors = new BufferedOutput;
    $output = new class($errors) extends BufferedOutput implements ConsoleOutputInterface
    {
        public function __construct(private OutputInterface $errors)
        {
            parent::__construct();
        }

        public function getErrorOutput(): OutputInterface
        {
            return $this->errors;
        }

        public function setErrorOutput(OutputInterface $error): void
        {
            $this->errors = $error;
        }

        public function section(): ConsoleSectionOutput
        {
            throw new LogicException('Not used.');
        }
    };

    $exit = Artisan::call('games:check-versions', $options, $output);

    return ['exit' => $exit, 'stdout' => $output->fetch(), 'stderr' => $errors->fetch()];
}

beforeEach(function () {
    $GLOBALS['checkVersionsFolders'] = [];
    $this->githubActions = getenv('GITHUB_ACTIONS');
    putenv('GITHUB_ACTIONS');
    config(['games.manifests' => [AlphaGame::class, BetaGame::class]]);
});

afterEach(function () {
    putenv($this->githubActions === false ? 'GITHUB_ACTIONS' : "GITHUB_ACTIONS={$this->githubActions}");

    foreach ($GLOBALS['checkVersionsFolders'] as $dir) {
        File::deleteDirectory($dir);
    }
});

describe('triggers and bumps', function () {
    it('passes an unchanged module', function () {
        moduleRepo();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "No game changed.\n", 'stderr' => '']);
    });

    it('fails a changed module without a bump', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n"]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[version.not-bumped] Alpha: app/Games/Alpha/Rules.php changed, but '
            .'app/Games/Alpha/CHANGELOG.md has 1.1.0, not above the base 1.1.0. Fix: add at least ## [1.1.1] - YYYY-MM-DD with notes on top, '
            .'choosing major, minor or patch per rule 3 of .ai/rules/game-modules.md, and set version() in tests/Fixtures/Games/Alpha/AlphaGame.php '
            .'to match. '.GUIDE_LINK."\n"]);
    });

    it('passes a bumped module', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "Alpha: changelog 1.1.0 -> 1.1.1 ok\n", 'stderr' => '']);
    });

    it('fails a version that is not above the base', function (string $changelog) {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => $changelog]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toStartWith('[version.not-bumped] Alpha:');
    })->with([
        'equal' => [changelog('1.1.0', '1.0.0')],
        'lower' => [changelog('1.0.9', '1.1.0', '1.0.0')],
    ]);

    it('compares versions as numbers', function () {
        moduleRepo(changelog('1.9.9'));
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.10.0', '1.9.9')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "Alpha: changelog 1.9.9 -> 1.10.0 ok\n", 'stderr' => '']);
    });

    it('fails a top heading that is not X.Y.Z, naming the file and line', function (string $version) {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog($version, '1.1.0', '1.0.0')]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toBe('[heading.malformed] Alpha: app/Games/Alpha/CHANGELOG.md:3: the top heading is not ## [X.Y.Z] (base 1.1.0). '
                .'Fix: put a ## [X.Y.Z] heading on top. '.GUIDE_LINK."\n");
    })->with(['leading zero' => '01.2.3', 'unreleased' => 'Unreleased', 'pre-release' => '1.2.0-beta.1']);

    // Value: protects=a head changelog with no ## heading fails as malformed, not as a crash; fails_when=the null-heading branch is
    // dropped and $heading['line'] is read from null; why_new=the malformed test always has a heading; seam=none; no_claim=none beyond protects
    it('fails a changelog with no ## heading', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => "# Changelog\n\nNothing yet.\n"]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[heading.malformed] Alpha: app/Games/Alpha/CHANGELOG.md: there is '
            .'no ## heading (base 1.1.0). Fix: put a ## [X.Y.Z] heading on top. '.GUIDE_LINK."\n"
            .'[heading.history-lost] Alpha: app/Games/Alpha/CHANGELOG.md lost the released ## [1.1.0], ## [1.0.0] (base 1.1.0). Fix: restore the '
            .'named headings in their order below the new heading. '.GUIDE_LINK."\n"]);
    });

    it('passes a changelog-only change that keeps every released heading', function () {
        moduleRepo();
        put(['app/Games/Alpha/CHANGELOG.md' => str_replace('Notes for 1.0.0.', 'Better notes.', changelog('1.1.0', '1.0.0'))]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "No game changed.\n", 'stderr' => '']);
    });

    it('passes platform-only changes', function () {
        moduleRepo();
        put([
            'tests/Feature/Games/ModuleBoundaryTest.php' => "<?php // changed\n",
            'app/Games/GameRegistry.php' => "<?php // changed\n",
            'app/Games/Contracts/GameManifest.php' => "<?php // changed\n",
            'app/Games/Contracts/MatchRules.php' => "<?php\n",
        ]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "No game changed.\n", 'stderr' => '']);
    });

    it('passes a new registered module as new', function () {
        moduleRepo();
        config(['games.manifests' => [AlphaGame::class, BetaGame::class, GammaGame::class]]);
        put(['app/Games/Gamma/GammaGame.php' => "<?php\n", 'app/Games/Gamma/CHANGELOG.md' => changelog('1.0.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "Gamma: changelog new -> 1.0.0 ok\n", 'stderr' => '']);
    });

    it('fails a new module without notes', function () {
        moduleRepo();
        config(['games.manifests' => [AlphaGame::class, BetaGame::class, GammaGame::class]]);
        put(['app/Games/Gamma/GammaGame.php' => "<?php\n", 'app/Games/Gamma/CHANGELOG.md' => "# Changelog\n\n## [1.0.0]\n\n### Added\n"]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[body.empty] Gamma: the top section ## [1.0.0] of '
            .'app/Games/Gamma/CHANGELOG.md has no notes (base new, head 1.0.0). Fix: add release notes. '.GUIDE_LINK."\n"]);
    });

    it('fails a new module that is not registered', function () {
        moduleRepo();
        put(['app/Games/Gamma/GammaGame.php' => "<?php\n", 'app/Games/Gamma/CHANGELOG.md' => changelog('1.0.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[module.orphan] app/Games/Gamma: no registered manifest owns '
            .'this game folder. Fix: register the manifest, restore the CHANGELOG, or delete the whole module. '.GUIDE_LINK."\n"]);
    });

    it('fails an existing module whose new top section has no notes', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => withEmptyTop(changelog('1.1.0', '1.0.0'), '1.2.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[body.empty] Alpha: the top section ## [1.2.0] of '
            .'app/Games/Alpha/CHANGELOG.md has no notes (base 1.1.0, head 1.2.0). Fix: add release notes. '.GUIDE_LINK."\n"]);
    });

    it('counts a note that starts with # as a note', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => Str::replaceFirst(
            "### Added\n\n", "### Fixed\n\n#123 fixed\n\n", withEmptyTop(changelog('1.1.0', '1.0.0'), '1.2.0'),
        )]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "Alpha: changelog 1.1.0 -> 1.2.0 ok\n", 'stderr' => '']);
    });

    it('fails a malformed base heading, naming the base ref', function () {
        moduleRepo(changelog('Unreleased', '1.1.0'));
        $mergeBase = git(repo(), 'rev-parse', 'HEAD');
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.2.0', '1.1.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[heading.malformed] Alpha: app/Games/Alpha/CHANGELOG.md at main '
            ."(merge-base {$mergeBase}): the top heading is not ## [X.Y.Z] (head 1.2.0). Fix: put a ## [X.Y.Z] heading on top. ".GUIDE_LINK."\n"]);
    });

    it('suggests the next minor at the highest patch', function () {
        moduleRepo(changelog('1.2.999999999'));
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n"]);
        commit();

        expect(checkVersions()['stderr'])->toContain('add at least ## [1.3.0] - YYYY-MM-DD');
    });
});

describe('history', function () {
    it('fails when the base top heading is gone', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.2.0', '1.0.0')]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[heading.history-lost] Alpha: app/Games/Alpha/CHANGELOG.md lost '
            .'the released ## [1.1.0] (base 1.1.0, head 1.2.0). Fix: restore the named headings in their order below the new heading. '.GUIDE_LINK."\n"]);
    });

    it('fails a bump that removes an older heading', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.2.0', '1.1.0')]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toContain('[heading.history-lost] Alpha: app/Games/Alpha/CHANGELOG.md lost the released ## [1.0.0] (base 1.1.0, head 1.2.0).');
    });

    it('fails headings out of order', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.2.0', '1.0.0', '1.1.0')]);
        commit();

        expect(checkVersions()['stderr'])->toStartWith('[heading.history-lost] Alpha:');
    });

    it('fails a changelog-only edit that drops a released section', function () {
        moduleRepo();
        put(['app/Games/Alpha/CHANGELOG.md' => changelog('1.1.0')]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stdout'])->toBe('')
            ->and($result['stderr'])->toStartWith('[heading.history-lost] Alpha: app/Games/Alpha/CHANGELOG.md lost the released ## [1.0.0] (base 1.1.0, head 1.1.0).');
    });
});

describe('whole tree, deletion and renames', function () {
    it('fails every folder of a module removed from the config only', function () {
        moduleRepo();
        config(['games.manifests' => [BetaGame::class]]);
        put(['config/games.php' => "<?php // beta\n"]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toContain('[module.orphan] app/Games/Alpha: no registered manifest owns this game folder.')
            ->toContain('[module.orphan] tests/Feature/Games/Alpha: no registered manifest owns this game folder.')
            ->toContain('[module.orphan] resources/js/games/alpha: no registered manifest owns this game folder.');
    });

    it('fails the remaining folders when only the PHP folder is deleted', function () {
        moduleRepo();
        config(['games.manifests' => [BetaGame::class]]);
        put(['app/Games/Alpha/AlphaGame.php' => null, 'app/Games/Alpha/Rules.php' => null, 'app/Games/Alpha/CHANGELOG.md' => null]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stdout'])->toBe("app/Games/Alpha: deleted, no files left on HEAD.\n")
            ->and($result['stderr'])->not->toContain('[module.orphan] app/Games/Alpha:')
            ->toContain('[module.orphan] tests/Feature/Games/Alpha:')
            ->toContain('[module.orphan] resources/js/games/alpha:');
    });

    it('notes a fully deleted module', function () {
        moduleRepo();
        config(['games.manifests' => [BetaGame::class]]);
        git(repo(), 'rm', '-q', '-r', 'app/Games/Alpha', 'tests/Feature/Games/Alpha', 'resources/js/games/alpha');
        put(['config/games.php' => "<?php // beta\n"]);
        commit();

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "app/Games/Alpha: deleted, no files left on HEAD.\n"
            ."resources/js/games/alpha: deleted, no files left on HEAD.\ntests/Feature/Games/Alpha: deleted, no files left on HEAD.\nNo game changed.\n", 'stderr' => '']);
    });

    it('fails a registered module whose changelog is deleted', function () {
        moduleRepo();
        put(['app/Games/Alpha/CHANGELOG.md' => null]);
        commit();

        expect(checkVersions())->toBe(['exit' => 1, 'stdout' => '', 'stderr' => '[module.orphan] app/Games/Alpha: CHANGELOG.md is missing while '
            .'module files remain. Fix: register the manifest, restore the CHANGELOG, or delete the whole module. '.GUIDE_LINK."\n"]);
    });

    it('fails an unowned folder the diff does not touch, naming no manifest', function () {
        moduleRepo();
        put(['resources/games/zeta/data.json' => "{}\n"]);
        commit('orphan on main');
        git(repo(), 'branch', '-f', 'main');
        put(['README.md' => "Platform.\n"]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toBe('[module.orphan] resources/games/zeta: no registered manifest owns this game folder. Fix: register the '
                .'manifest, restore the CHANGELOG, or delete the whole module. '.GUIDE_LINK."\n");
    });

    it('continues the version line of a renamed module folder', function (bool $bumped) {
        moduleRepo();
        app()->instance(GammaGame::class, new GammaGame('alpha'));
        config(['games.manifests' => [GammaGame::class, BetaGame::class]]);
        git(repo(), 'mv', 'app/Games/Alpha', 'app/Games/Gamma');
        git(repo(), 'mv', 'tests/Feature/Games/Alpha', 'tests/Feature/Games/Gamma');

        if ($bumped) {
            put(['app/Games/Gamma/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0')]);
        }

        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe($bumped ? 0 : 1)
            ->and($result['stdout'])->toBe("app/Games/Alpha: deleted, no files left on HEAD.\ntests/Feature/Games/Alpha: deleted, no files left on HEAD.\n".($bumped ? "Alpha: changelog 1.1.0 -> 1.1.1 ok\n" : ''))
            ->and($result['stderr'])->toBe($bumped ? '' : '[version.not-bumped] Alpha: app/Games/Gamma/AlphaGame.php, app/Games/Gamma/Rules.php, '
                .'tests/Feature/Games/Gamma/PlayTest.php changed, but app/Games/Gamma/CHANGELOG.md has 1.1.0, not above the base 1.1.0. Fix: add at least ## [1.1.1] - YYYY-MM-DD with '
                .'notes on top, choosing major, minor or patch per rule 3 of .ai/rules/game-modules.md, and set version() in '
                .'tests/Fixtures/Games/Gamma/GammaGame.php to match. '.GUIDE_LINK."\n");
    })->with(['without a bump' => false, 'with a bump' => true]);

    it('refuses two deleted and two new modules in one diff', function () {
        moduleRepo();
        config(['games.manifests' => [GammaGame::class, TicTacToe::class]]);
        git(repo(), 'rm', '-q', '-r', 'app/Games/Alpha', 'tests/Feature/Games/Alpha', 'resources/js/games/alpha', 'app/Games/Beta');
        put([
            'app/Games/Gamma/GammaGame.php' => "<?php\n",
            'app/Games/Gamma/CHANGELOG.md' => changelog('1.0.0'),
            'app/Games/TicTacToe/TicTacToe.php' => "<?php\n",
            'app/Games/TicTacToe/CHANGELOG.md' => changelog('1.0.0'),
        ]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toBe('[module.ambiguous] app/Games/Alpha, app/Games/Beta -> app/Games/Gamma, app/Games/TicTacToe: 2 deleted '
                .'and 2 new modules in one diff. Fix: give each game its own Folder, slug and paths; split a multi-module rename into separate '
                .'pull requests. '.GUIDE_LINK."\n");
    });
});

describe('registry configuration', function () {
    it('refuses a path with two owners', function (Closure $register) {
        moduleRepo();
        $register();

        $result = checkVersions();

        expect($result['exit'])->toBe(2)
            ->and($result['stdout'])->toBe('')
            ->and($result['stderr'])->toStartWith('[module.ambiguous] ')
            ->toEndWith(' Fix: give each game its own Folder, slug and paths; split a multi-module rename into separate pull requests. '.GUIDE_LINK."\n");
    })->with([
        'declared path in another module' => fn () => app()->instance(AlphaGame::class, new AlphaGame(paths: ['app/Games/Beta/BetaGame.php'])),
        'shared slug' => fn () => app()->instance(BetaGame::class, new BetaGame('alpha')),
        'shared Folder' => fn () => config(['games.manifests' => [AlphaGame::class, AlphaTwinGame::class]]),
    ]);

    it('refuses a manifest outside a Games\<Folder> namespace', function () {
        moduleRepo();
        config(['games.manifests' => [AlphaGame::class, BetaGame::class, ExampleGame::class]]);

        expect(checkVersions())->toBe(['exit' => 2, 'stdout' => '', 'stderr' => '[module.unmapped] Tests\Fixtures\Games\ExampleGame: the class has no '
            .'Folder, a namespace segment after the last \Games\. Fix: move the manifest into app/Games/<Folder>/. '.GUIDE_LINK."\n"]);
    });

    it('refuses overlapping declared paths', function () {
        moduleRepo();
        app()->instance(AlphaGame::class, new AlphaGame(paths: ['resources/maps']));
        app()->instance(BetaGame::class, new BetaGame(paths: ['resources/maps/a.json']));

        $result = checkVersions();

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toStartWith('[module.ambiguous] Tests\Fixtures\Games\Alpha\AlphaGame and Tests\Fixtures\Games\Beta\BetaGame: '
                .'the declared paths resources/maps and resources/maps/a.json overlap.');
    });

    it('refuses a bad declared path', function (string $path, string $problem) {
        moduleRepo();
        app()->instance(AlphaGame::class, new AlphaGame(paths: [$path]));

        expect(checkVersions())->toBe(['exit' => 2, 'stdout' => '', 'stderr' => '[module.bad-path] Tests\Fixtures\Games\Alpha\AlphaGame: the '
            ."versionedPaths() entry \"{$path}\" {$problem}. Fix: fix the entry in tests/Fixtures/Games/Alpha/AlphaGame.php; deleting or renaming a "
            .'declared file means updating versionedPaths() in the same pull request, plus its runtime readers (for goteborg.json: '
            .'AppServiceProvider.php:26, SimulateGames.php:38). '.GUIDE_LINK."\n"]);
    })->with([
        'missing on HEAD' => ['resources/maps/missing.json', 'does not exist on HEAD'],
        'with ..' => ['resources/../maps/a.json', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
        'absolute' => ['/resources/maps/a.json', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
        'glob' => ['resources/maps/*.json', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
        'empty' => ['', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
        'backslash' => ['resources\\maps\\a.json', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
        'Windows absolute' => ['C:\\repo\\resources\\maps\\a.json', 'is not a repo-relative path: no leading or trailing /, no . or .. segment, no glob character or backslash'],
    ]);
});

describe('paths', function () {
    it('reports every changed game', function () {
        moduleRepo();
        put([
            'app/Games/Alpha/Rules.php' => "<?php // changed\n",
            'app/Games/Alpha/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0'),
            'app/Games/Beta/BetaGame.php' => "<?php // changed\n",
        ]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stdout'])->toBe("Alpha: changelog 1.1.0 -> 1.1.1 ok\n")
            ->and($result['stderr'])->toStartWith('[version.not-bumped] Beta: app/Games/Beta/BetaGame.php changed, but app/Games/Beta/CHANGELOG.md has 2.0.0, not above the base 2.0.0.');
    });

    it('ignores a change on the base after branching', function () {
        moduleRepo();
        put(['README.md' => "Platform.\n"]);
        commit();
        git(repo(), 'checkout', '-q', 'main');
        put(['app/Games/Beta/BetaGame.php' => "<?php // changed on main\n", 'app/Games/Beta/CHANGELOG.md' => changelog('2.0.1', '2.0.0')]);
        commit('main moves on');
        git(repo(), 'checkout', '-q', 'feature');

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "No game changed.\n", 'stderr' => '']);
    });

    it('compares with the merge-base when the base advanced on the same game', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0')]);
        commit();
        git(repo(), 'checkout', '-q', 'main');
        put(['app/Games/Alpha/AlphaGame.php' => "<?php // changed on main\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.2.0', '1.1.0', '1.0.0')]);
        commit('main moves on');
        git(repo(), 'checkout', '-q', 'feature');

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "Alpha: changelog 1.1.0 -> 1.1.1 ok\n", 'stderr' => '']);
    });

    it('triggers its game from a non-ASCII path', function () {
        moduleRepo();
        put(['resources/js/games/alpha/art/göteborg.svg' => "<svg/>\n"]);
        commit();

        expect(checkVersions()['stderr'])->toStartWith('[version.not-bumped] Alpha: resources/js/games/alpha/art/göteborg.svg changed,');
    });

    it('triggers both games of a cross-module rename', function () {
        moduleRepo();
        git(repo(), 'mv', 'app/Games/Alpha/Rules.php', 'app/Games/Beta/Rules.php');
        commit();

        expect(checkVersions()['stderr'])
            ->toContain('[version.not-bumped] Alpha: app/Games/Alpha/Rules.php changed,')
            ->toContain('[version.not-bumped] Beta: app/Games/Beta/Rules.php changed,');
    });

    it('treats a declared versioned path as part of its game', function (bool $bumped) {
        moduleRepo();
        app()->instance(AlphaGame::class, new AlphaGame(paths: ['resources/maps/a.json']));
        put(['resources/maps/a.json' => "{\"changed\": true}\n"] + ($bumped ? ['app/Games/Alpha/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0')] : []));
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe($bumped ? 0 : 1)
            ->and($bumped ? $result['stdout'] : $result['stderr'])->toStartWith($bumped
                ? 'Alpha: changelog 1.1.0 -> 1.1.1 ok'
                : '[version.not-bumped] Alpha: resources/maps/a.json changed,');
    })->with(['without a bump' => false, 'with a bump' => true]);
});

describe('git', function () {
    it('refuses a base that is not a commit', function (string $base) {
        moduleRepo();

        $result = checkVersions(['--base' => $base]);

        expect($result['exit'])->toBe(2)
            ->and($result['stdout'])->toBe('')
            ->and($result['stderr'])->toStartWith("[git.base-unresolved] {$base}: git rev-parse --verify found no commit (")
            ->toEndWith('). Fix: git fetch origin main, or pass --base=<ref>. The guard is read-only and safe to rerun. '.GUIDE_LINK."\n");
    })->with(['option-like' => '-x', 'unknown' => 'nope']);

    it('refuses a shallow clone without the merge-base', function () {
        $origin = moduleRepo();
        put(['README.md' => "Platform.\n"]);
        commit();
        git($origin, 'checkout', '-q', 'main');
        put(['README.md' => "Main.\n"]);
        commit('main moves on');
        git($origin, 'checkout', '-q', 'feature');
        $clone = tempFolder();
        git($clone, 'clone', '-q', '--depth', '1', '--no-single-branch', '--branch', 'feature', "file://{$origin}", '.');
        config(['games.repository_path' => $clone]);

        $result = checkVersions(['--base' => 'origin/main']);

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toStartWith('[git.shallow] origin/main: git merge-base failed in a shallow clone')
            ->toContain('Fix: git fetch --unshallow locally; in CI, the checkout needs fetch-depth: 2. The guard is read-only and safe to rerun.');
    });

    it('passes a depth-2 clone of a merge commit against its first parent', function () {
        $origin = moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n", 'app/Games/Alpha/CHANGELOG.md' => changelog('1.1.1', '1.1.0', '1.0.0')]);
        commit();
        git($origin, 'checkout', '-q', 'main');
        put(['README.md' => "Main.\n"]);
        commit('main moves on');
        git($origin, 'merge', '-q', '--no-ff', '-m', 'merge', 'feature');
        $clone = tempFolder();
        git($clone, 'clone', '-q', '--depth', '2', "file://{$origin}", '.');
        config(['games.repository_path' => $clone]);

        expect(checkVersions(['--base' => 'HEAD^1']))->toBe(['exit' => 0, 'stdout' => "Alpha: changelog 1.1.0 -> 1.1.1 ok\n", 'stderr' => '']);
    });

    it('refuses unrelated histories', function () {
        moduleRepo();
        git(repo(), 'checkout', '-q', '--orphan', 'other');
        commit('unrelated');
        git(repo(), 'checkout', '-q', 'feature');

        $result = checkVersions(['--base' => 'other']);

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toStartWith('[git.no-merge-base] other: git merge-base found no common commit with HEAD')
            ->toContain('Fix: pass --base=<ref> that shares history. The guard is read-only and safe to rerun.');
    });

    it('fails on any other git failure and never passes', function () {
        moduleRepo();
        $tree = git(repo(), 'rev-parse', 'main:resources/js/games/alpha');
        put(['resources/js/games/alpha/pages/play.tsx' => "export default {};\n"]);
        commit();
        File::delete(repo().'/.git/objects/'.substr($tree, 0, 2).'/'.substr($tree, 2));

        $result = checkVersions();

        expect($result['exit'])->toBe(2)
            ->and($result['stdout'])->not->toContain('No game changed.')
            ->and($result['stderr'])->toStartWith('[git.failed] git diff -z --name-only --no-renames ')
            ->toContain('Fix: fix the repository state, then rerun. The guard is read-only and safe to rerun.');
    });

    it('reports a crash with the git command it was running, and the trace only under -v', function (bool $verbose) {
        $dir = sys_get_temp_dir().'/check-versions-missing-'.Str::random(10);
        config(['games.repository_path' => $dir]);

        $result = checkVersions(['--base' => 'main'] + ($verbose ? ['-v' => true] : []));

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toStartWith('[guard.crash] Symfony\Component\Process\Exception\RuntimeException: ')
            ->toContain('(running git rev-parse --verify --end-of-options main^{commit}). Fix: rerun with -v for the trace; report it if it persists. '.GUIDE_LINK)
            ->and(str_contains($result['stderr'], '#0 '))->toBe($verbose);
    })->with(['plain' => false, 'verbose' => true]);
});

describe('dirty tree', function () {
    it('refuses uncommitted changes in a game folder', function (Closure $change) {
        moduleRepo();
        $change();

        expect(checkVersions())->toBe(['exit' => 2, 'stdout' => '', 'stderr' => '[git.dirty] app/Games/Alpha/Rules.php: uncommitted changes '
            .'under game paths or in config/games.php. Fix: commit them, then rerun. The guard is read-only and safe to rerun. '.GUIDE_LINK."\n"]);
    })->with([
        'staged' => function () {
            put(['app/Games/Alpha/Rules.php' => "<?php // staged\n"]);
            git(repo(), 'add', 'app/Games/Alpha/Rules.php');
        },
        'unstaged' => fn () => put(['app/Games/Alpha/Rules.php' => "<?php // unstaged\n"]),
        'untracked' => function () {
            put(['app/Games/Alpha/Rules.php' => null]);
            git(repo(), 'rm', '-q', '--cached', 'app/Games/Alpha/Rules.php');
            commit();
            put(['app/Games/Alpha/Rules.php' => "<?php // untracked\n"]);
        },
        // Value: protects=a staged rename out of a game folder blocks on its source path; fails_when=the R/C source-path entry is
        // not read; why_new=other rows have one path per entry; seam=none; no_claim=copies (C) share the branch but are not run
        'staged rename out' => fn () => git(repo(), 'mv', 'app/Games/Alpha/Rules.php', 'Rules.php'),
    ]);

    it('ignores uncommitted platform files', function (string $path) {
        moduleRepo();
        put([$path => "<?php // dirty\n"]);

        expect(checkVersions())->toBe(['exit' => 0, 'stdout' => "No game changed.\n", 'stderr' => '']);
    })->with(['contracts' => 'app/Games/Contracts/GameManifest.php', 'loose file' => 'app/Games/GameRegistry.php']);

    it('refuses an uncommitted registry or declared path', function (string $path) {
        moduleRepo();
        app()->instance(AlphaGame::class, new AlphaGame(paths: ['resources/maps/a.json']));
        put([$path => "dirty\n"]);

        $result = checkVersions();

        expect($result['exit'])->toBe(2)
            ->and($result['stderr'])->toStartWith("[git.dirty] {$path}: uncommitted changes");
    })->with(['registry' => 'config/games.php', 'declared path' => 'resources/maps/a.json']);
});

describe('output', function () {
    it('writes one GitHub annotation per failing game and code', function () {
        moduleRepo();
        putenv('GITHUB_ACTIONS=true');
        put([
            "app/Games/Alpha/100%\r\n.php" => "<?php\n",
            'app/Games/Alpha/CHANGELOG.md' => withEmptyTop(changelog('1.1.0', '1.0.0'), '1.1.0'),
        ]);
        commit();

        $result = checkVersions();

        expect($result['exit'])->toBe(1)
            ->and($result['stderr'])->toBe('::error file=app/Games/Alpha/CHANGELOG.md::[version.not-bumped] Alpha: app/Games/Alpha/100%25%0D%0A.php '
                .'changed, but app/Games/Alpha/CHANGELOG.md has 1.1.0, not above the base 1.1.0. Fix: add at least ## [1.1.1] - YYYY-MM-DD with notes '
                .'on top, choosing major, minor or patch per rule 3 of .ai/rules/game-modules.md, and set version() in '
                .'tests/Fixtures/Games/Alpha/AlphaGame.php to match. '.GUIDE_LINK."\n"
                .'::error file=app/Games/Alpha/CHANGELOG.md::[body.empty] Alpha: the top section ## [1.1.0] of app/Games/Alpha/CHANGELOG.md has no '
                .'notes (base 1.1.0, head 1.1.0). Fix: add release notes. '.GUIDE_LINK."\n");
    });

    it('prints a formatter tag in a path as typed', function (bool $github) {
        moduleRepo();
        $github && putenv('GITHUB_ACTIONS=true');
        put(['resources/js/games/<info>x</info>/a.txt' => "x\n"]);
        commit();

        $message = '[module.orphan] resources/js/games/<info>x<: no registered manifest owns this game folder. Fix: register the manifest, '
            .'restore the CHANGELOG, or delete the whole module. '.GUIDE_LINK."\n";

        expect(checkVersions()['stderr'])->toBe($github ? '::error file=resources/js/games/<info>x<::'.$message : $message);
    })->with(['plain' => false, 'annotation' => true]);

    it('escapes property delimiters in the annotation file only', function () {
        moduleRepo();
        putenv('GITHUB_ACTIONS=true');
        put(['resources/js/games/a,b:c/a.txt' => "x\n"]);
        commit();

        expect(checkVersions()['stderr'])->toBe('::error file=resources/js/games/a%2Cb%3Ac::[module.orphan] resources/js/games/a,b:c: no registered '
            .'manifest owns this game folder. Fix: register the manifest, restore the CHANGELOG, or delete the whole module. '.GUIDE_LINK."\n");
    });

    it('writes plain text outside GitHub Actions', function () {
        moduleRepo();
        put(['app/Games/Alpha/Rules.php' => "<?php // changed\n"]);
        commit();

        expect(checkVersions()['stderr'])->toStartWith('[version.not-bumped] ')->not->toContain('::');
    });
});
