<?php

namespace App\Console\Commands;

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\GameRegistry;
use App\Models\BoardGame;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Contracts\Container\BindingResolutionException;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;
use UnexpectedValueException;

#[Signature('games:sync
    {--allow-downgrade : Accept a lower manifest version during a rollback}
    {--check : Write nothing, and fail when the catalog and the manifests differ}')]
#[Description('Create or update the board-game catalog from the game manifests in config/games.php')]
class SyncGames extends Command
{
    /** SemVer `X.Y.Z` without leading zeros, each part at most 9 digits. games:check-versions uses it too. */
    public const string VERSION_PATTERN = '/\A(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\z/';

    private const string KEBAB_CASE_PATTERN = '/\A[a-z0-9]+(-[a-z0-9]+)*\z/';

    /** The slug of the platform's own avatars, `general/<name>`. */
    private const string RESERVED_SLUG = 'general';

    private const int MAX_AVATARS = 2;

    /** The column length of users.avatar. */
    private const int MAX_AVATAR_KEY_LENGTH = 255;

    /** The column lengths of board_games. */
    private const array MAX_LENGTHS = ['key' => 64, 'slug' => 64, 'name' => 100, 'description' => 255, 'version' => 32];

    /** @var list<string> */
    private array $failures = [];

    private bool $committed = false;

    public function handle(GameRegistry $registry): int
    {
        $this->failures = [];

        try {
            $classes = $registry->classes();
        } catch (UnexpectedValueException) {
            $this->failures[] = '[config.invalid] config/games.php: manifests '.$this->show(config('games.manifests'))
                .' is not a list of class strings. Fix: list the manifest classes, like [MyGame::class].';

            return $this->reportFailures();
        }

        if ($this->option('check')) {
            return $this->check($classes);
        }

        try {
            $result = Cache::lock('games:sync', 600)->get(fn () => $this->sync($classes));
        } catch (QueryException $exception) {
            $this->output->getErrorStyle()->writeln($this->committed
                ? '[db.write] Changes were committed, but releasing the sync lock failed ('.$exception::class.'). Fix: re-run games:sync once the lock expires (within 10 minutes) to confirm.'
                : '[db.write] No changes written (transaction rolled back); safe to re-run. '.$exception::class);

            if ($this->output->isVerbose()) {
                throw $exception;
            }

            return self::FAILURE;
        }

        if (! is_int($result)) {
            $this->output->getErrorStyle()->writeln('[sync.locked] Another games:sync is running. Fix: wait for it to finish, then re-run; the lock of a killed run expires within 10 minutes.');

            return self::FAILURE;
        }

        return $result;
    }

    /**
     * Check every manifest, then write all of them or nothing.
     *
     * @param  list<string>  $classes
     */
    private function sync(array $classes): int
    {
        $this->committed = false;
        $manifests = $this->readAll($classes);

        $written = DB::transaction(function () use ($manifests) {
            $stored = BoardGame::query()->lockForUpdate()->get();

            foreach ($manifests as $manifest) {
                $this->checkStored($manifest, $stored);
            }

            return $this->failures === [] ? $this->write($manifests, $stored->keyBy('key')) : null;
        });
        $this->committed = $written !== null;

        if ($written === null) {
            return $this->reportFailures();
        }

        foreach ($written['results'] as $key => $result) {
            if (isset($written['downgrades'][$key])) {
                $this->warn("{$key}: downgraded {$written['downgrades'][$key]}");
            }

            $this->line("{$key}: {$result}");
        }

        foreach ($written['retired'] as $key) {
            $this->warn("{$key}: retired");
        }

        $count = count($manifests);
        $results = array_count_values($written['results']) + ['created' => 0, 'updated' => 0, 'unchanged' => 0, 'restored' => 0];
        $this->info("Synced {$count} ".Str::plural('manifest', $count).": {$results['created']} created, {$results['updated']} updated, "
            ."{$results['unchanged']} unchanged, ".count($written['retired'])." retired, {$results['restored']} restored.");

        return self::SUCCESS;
    }

    /**
     * Check every manifest as a sync does, then name every difference that a sync would write.
     *
     * @param  list<string>  $classes
     */
    private function check(array $classes): int
    {
        $manifests = $this->readAll($classes);
        $stored = BoardGame::query()->get();

        foreach ($manifests as $manifest) {
            $this->checkStored($manifest, $stored);
        }

        if ($this->failures !== []) {
            return $this->reportFailures();
        }

        $rows = $stored->keyBy('key');

        foreach ($manifests as $manifest) {
            $key = $manifest['key'];
            $game = $rows->get($key) ?? new BoardGame;

            $result = $this->fill($game, $manifest);

            if ($result === 'created') {
                $this->differ('missing', $key, 'is registered but has no row in board_games');
            } elseif ($result === 'restored') {
                $this->differ('retired', $key, 'is registered but its row in board_games is retired');
            } elseif ($result === 'updated') {
                foreach (array_keys($game->getDirty()) as $field) {
                    $this->differ('changed', $key, "{$field} is {$this->show($game->getOriginal($field))} in board_games but {$this->show($game->{$field})} in the manifest");
                }
            }
        }

        foreach ($this->unregistered($manifests, $rows) as $key => $game) {
            $this->differ('extra', $key, 'has an active row in board_games but is not registered');
        }

        if ($this->failures !== []) {
            return $this->reportFailures();
        }

        $count = count($manifests);
        $this->info("In step: {$count} ".Str::plural('manifest', $count).'.');

        return self::SUCCESS;
    }

    /**
     * Read and check every manifest without the stored rows.
     *
     * @param  list<string>  $classes
     * @return list<array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}>
     */
    private function readAll(array $classes): array
    {
        $manifests = array_values(array_filter(array_map($this->read(...), $classes)));
        $this->checkUnique($manifests);

        return $manifests;
    }

    /**
     * Read the values of a manifest once and check them on their own. Null when the class gives no manifest.
     *
     * @return array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}|null
     */
    private function read(string $class): ?array
    {
        try {
            if (! class_exists($class)) {
                return $this->reject($class, 'class', 'missing', $class, 'does not exist', 'check the class name in config/games.php');
            }

            $manifest = $this->laravel->make($class);

            if (! $manifest instanceof GameManifest) {
                return $this->reject($class, 'class', 'contract', $class, 'does not implement '.GameManifest::class, 'implement the contract');
            }

            $values = [
                'class' => $class,
                'key' => $manifest->key(),
                'slug' => $manifest->slug(),
                'name' => $manifest->name(),
                'description' => $manifest->description(),
                'version' => $manifest->version(),
                'is_beta' => $manifest->stage() !== GameStage::Released,
            ];
            $minPlayers = $manifest->minPlayers();
            $maxPlayers = $manifest->maxPlayers();
            $avatars = $manifest->avatars();
            $routesFile = $manifest->routesFile();
        } catch (BindingResolutionException) {
            return $this->reject($class, 'class', 'unresolvable', $class, 'cannot be built by the container', 'give the manifest a constructor without required values');
        } catch (Throwable $exception) {
            $this->failures[] = "[manifest.error] {$class}: ".$exception::class.' while reading the manifest. Fix: make every manifest method return its value.';

            return null;
        }

        foreach (['key', 'slug'] as $field) {
            if (! preg_match(self::KEBAB_CASE_PATTERN, $values[$field])) {
                $this->reject($class, $field, 'format', $values[$field], 'is not lowercase kebab-case', 'use lowercase letters, digits and single hyphens');
            }
        }

        if ($values['slug'] === self::RESERVED_SLUG) {
            $this->reject($class, 'slug', 'reserved', $values['slug'], 'is reserved for the platform avatars', 'choose another slug');
        }

        foreach (['name', 'description'] as $field) {
            if (Str::trim($values[$field]) === '') {
                $this->reject($class, $field, 'empty', $values[$field], 'is empty', "write the game's {$field}");
            }
        }

        if (! preg_match(self::VERSION_PATTERN, $values['version'])) {
            $this->reject($class, 'version', 'semver', $values['version'], 'is not SemVer X.Y.Z', 'use three numbers without leading zeros, like 1.0.0');
        }

        foreach (['name', 'description'] as $field) {
            if (! mb_check_encoding($values[$field], 'UTF-8')) {
                $this->reject($class, $field, 'encoding', $values[$field], 'is not valid UTF-8', 'save the text as UTF-8');
            }
        }

        foreach (self::MAX_LENGTHS as $field => $maxLength) {
            if (mb_strlen($values[$field]) > $maxLength) {
                $this->reject($class, $field, 'length', $values[$field], "is longer than {$maxLength} characters", "shorten it to at most {$maxLength} characters");
            }
        }

        if ($minPlayers < 1) {
            $this->reject($class, 'minPlayers', 'min', $minPlayers, 'is below 1', 'allow at least 1 player');
        }

        if ($maxPlayers < $minPlayers) {
            $this->reject($class, 'maxPlayers', 'below_min', $maxPlayers, "is below minPlayers {$minPlayers}", 'make maxPlayers at least minPlayers');
        }

        if (count($avatars) > self::MAX_AVATARS) {
            $this->reject($class, 'avatars', 'max', count($avatars), 'is more than '.self::MAX_AVATARS, 'contribute at most '.self::MAX_AVATARS.' avatars');
        }

        foreach ($avatars as $avatar => $label) {
            if (! str_starts_with($avatar, "{$values['slug']}/") || ! preg_match(self::KEBAB_CASE_PATTERN, Str::after($avatar, '/'))) {
                $this->reject($class, 'avatars', 'format', $avatar, "is not \"{$values['slug']}/<name>\" in lowercase kebab-case", "give each avatar a key like \"{$values['slug']}/red-token\" with its English label");
            }

            if (Str::trim($label) === '') {
                $this->reject($class, 'avatars', 'empty', $label, "is an empty label for \"{$avatar}\"", "write the avatar's English label");
            }

            if (! mb_check_encoding($label, 'UTF-8')) {
                $this->reject($class, 'avatars', 'encoding', $label, "is not a valid UTF-8 label for \"{$avatar}\"", 'save the text as UTF-8');
            }

            if (mb_strlen($avatar) > self::MAX_AVATAR_KEY_LENGTH) {
                $this->reject($class, 'avatars', 'length', $avatar, 'is longer than '.self::MAX_AVATAR_KEY_LENGTH.' characters', 'shorten it to at most '.self::MAX_AVATAR_KEY_LENGTH.' characters');
            }
        }

        if ($routesFile !== null && ! is_file($routesFile)) {
            $this->reject($class, 'routes', 'missing', $routesFile, 'is not a file', 'create the file');
        }

        return $values;
    }

    /**
     * Check that no two manifests share a key or a slug.
     *
     * @param  list<array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}>  $manifests
     */
    private function checkUnique(array $manifests): void
    {
        $owners = ['key' => [], 'slug' => []];

        foreach ($manifests as $manifest) {
            foreach ($owners as $field => $classes) {
                $owner = $classes[$manifest[$field]] ?? null;

                if ($owner !== null) {
                    $this->reject($manifest['class'], $field, 'duplicate', $manifest[$field], "is also used by {$owner}", "give each game its own {$field}");
                }

                $owners[$field][$manifest[$field]] ??= $manifest['class'];
            }
        }
    }

    /**
     * Check a manifest against the stored rows: its slug and version may not go back on what was synced.
     *
     * @param  array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}  $manifest
     * @param  Collection<int, BoardGame>  $stored
     */
    private function checkStored(array $manifest, Collection $stored): void
    {
        $class = $manifest['class'];
        $own = $stored->first(fn (BoardGame $game) => $game->key === $manifest['key']);
        $holder = $stored->first(fn (BoardGame $game) => $game->slug === $manifest['slug'] && $game->key !== $manifest['key']);

        if ($holder !== null) {
            $state = $holder->retired_at === null ? 'active' : 'retired';
            $this->reject($class, 'slug', 'taken', $manifest['slug'], "is held by key \"{$holder->key}\" ({$state})", 'choose another slug; a slug is never reused');
        }

        if ($own === null) {
            return;
        }

        if ($own->slug !== $manifest['slug']) {
            $this->reject($class, 'slug', 'permanent', $manifest['slug'], "differs from the stored slug \"{$own->slug}\"", "change it back to \"{$own->slug}\"; a slug never changes once synced");
        }

        $isLower = preg_match(self::VERSION_PATTERN, $manifest['version']) && version_compare($manifest['version'], $own->version, '<');

        if ($isLower && ! $this->option('allow-downgrade')) {
            $this->reject($class, 'version', 'lower', $manifest['version'], "is lower than the stored version (stored {$own->version}, manifest {$manifest['version']})",
                "raise it above {$own->version}, or run games:sync --allow-downgrade for a rollback");
        }
    }

    /**
     * Create or update a row for every manifest and retire the active rows whose key left the registry.
     *
     * @param  list<array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}>  $manifests
     * @param  Collection<string, BoardGame>  $stored
     * @return array{results: array<string, string>, downgrades: array<string, string>, retired: list<string>}
     */
    private function write(array $manifests, Collection $stored): array
    {
        $results = [];
        $downgrades = [];
        $retired = [];

        foreach ($manifests as $manifest) {
            $game = $stored->get($manifest['key']) ?? new BoardGame;

            if ($game->exists && version_compare($manifest['version'], $game->version, '<')) {
                $downgrades[$manifest['key']] = "{$game->version} -> {$manifest['version']}";
            }

            $results[$manifest['key']] = $this->fill($game, $manifest);
            $game->saveOrFail();
        }

        foreach ($this->unregistered($manifests, $stored) as $key => $game) {
            $game->fill(['retired_at' => now()])->saveOrFail();
            $retired[] = $key;
        }

        return ['results' => $results, 'downgrades' => $downgrades, 'retired' => $retired];
    }

    /**
     * Give a row the values of its manifest without saving it, and tell what saving it does.
     *
     * @param  array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}  $manifest
     * @return 'created'|'restored'|'updated'|'unchanged'
     */
    private function fill(BoardGame $game, array $manifest): string
    {
        $wasRetired = $game->retired_at !== null;
        $game->fill([...Arr::except($manifest, 'class'), 'retired_at' => null]);

        return match (true) {
            ! $game->exists => 'created',
            $wasRetired => 'restored',
            $game->isDirty() => 'updated',
            default => 'unchanged',
        };
    }

    /**
     * Get the active rows whose key left the registry.
     *
     * @param  list<array{class: string, key: string, slug: string, name: string, description: string, version: string, is_beta: bool}>  $manifests
     * @param  Collection<string, BoardGame>  $stored
     * @return Collection<string, BoardGame>
     */
    private function unregistered(array $manifests, Collection $stored): Collection
    {
        $keys = array_column($manifests, 'key');

        return $stored->filter(fn (BoardGame $game) => $game->retired_at === null && ! in_array($game->key, $keys, true));
    }

    /**
     * Collect a difference between the catalog and the manifests, which a sync would write.
     */
    private function differ(string $rule, string $key, string $problem): void
    {
        $this->failures[] = "[row.{$rule}] {$key}: {$problem}. Fix: run games:sync.";
    }

    /**
     * Collect a failure in the form `[<field>.<rule>] <class>: <field> <value> <problem>. Fix: <change>.`
     */
    private function reject(string $class, string $field, string $rule, mixed $value, string $problem, string $fix): null
    {
        $this->failures[] = "[{$field}.{$rule}] {$class}: {$field} {$this->show($value)} {$problem}. Fix: {$fix}.";

        return null;
    }

    /**
     * Show a value with its quotes and control characters visible, so that a stray space or newline can be seen.
     */
    private function show(mixed $value): string
    {
        return is_string($value)
            ? '"'.addcslashes($value, "\0..\37\"").'"'
            : (string) json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /**
     * Print every collected failure to stderr.
     */
    private function reportFailures(): int
    {
        $errors = $this->output->getErrorStyle();

        foreach ($this->failures as $failure) {
            $errors->writeln($failure);
        }

        $errors->writeln('No changes written.');

        return self::FAILURE;
    }
}
