<?php

namespace App\Games;

use App\Enums\GameStage;
use App\Enums\Role;
use App\Games\Contracts\GameManifest;
use App\Games\Contracts\HasChat;
use App\Games\Contracts\SharesResult;
use App\Http\Middleware\EnsureGameIsVisible;
use App\Models\BoardGame;
use App\Models\User;
use Illuminate\Contracts\Container\Container;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Routing\Exceptions\UrlGenerationException;
use Illuminate\Support\Facades\Lang;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use stdClass;
use Throwable;
use UnexpectedValueException;

/**
 * The games of config/games.php. It reads the config on every call, so a changed config is seen at once.
 */
class GameRegistry
{
    public function __construct(private Container $container) {}

    /**
     * Get the configured manifest classes.
     *
     * @return list<string>
     *
     * @throws UnexpectedValueException When games.manifests is not a list of strings.
     */
    public function classes(): array
    {
        $classes = config('games.manifests');

        if (! is_array($classes) || ! array_is_list($classes) || array_filter($classes, fn ($class) => ! is_string($class)) !== []) {
            throw new UnexpectedValueException('games.manifests is not a list of class strings.');
        }

        return $classes;
    }

    /**
     * Get the manifest of every configured game.
     *
     * @return list<GameManifest>
     */
    public function manifests(): array
    {
        return array_map(fn (string $class): GameManifest => $this->container->make($class), $this->classes());
    }

    /**
     * Get the manifest of every configured game that can be built. A class that cannot be built or is no manifest is
     * logged and skipped, so one broken game never hides another.
     *
     * @return list<GameManifest>
     */
    public function readableManifests(): array
    {
        $manifests = [];

        foreach ($this->classes() as $class) {
            try {
                // Inside the try: autoloading a manifest file with a syntax error throws, and must not fail the boot.
                if (! class_exists($class)) {
                    self::warn($class, 'class.missing', "class \"{$class}\" does not exist", 'check the class name in config/games.php');

                    continue;
                }

                $manifest = $this->container->make($class);
            } catch (Throwable $exception) {
                self::warn($class, 'class.unresolvable', "class \"{$class}\" cannot be built by the container", 'give the manifest a constructor without required values', $exception);

                continue;
            }

            if (! $manifest instanceof GameManifest) {
                self::warn($class, 'class.contract', "class \"{$class}\" does not implement ".GameManifest::class, 'implement the contract');

                continue;
            }

            $manifests[] = $manifest;
        }

        return $manifests;
    }

    /**
     * Register the routes of every readable game that has them, each behind the check that the visitor may see that game.
     * A game whose key or file cannot be given is logged and skipped.
     */
    public function registerRoutes(): void
    {
        foreach ($this->readableManifests() as $manifest) {
            try {
                $key = $manifest->key();
                $file = $manifest->routesFile();
            } catch (Throwable $exception) {
                self::warn($manifest::class, 'manifest.error', $exception::class.' while reading the key or the routes file', 'make every manifest method return its value', $exception);

                continue;
            }

            if ($file !== null && ! is_file($file)) {
                self::warn($manifest::class, 'routes.missing', "routes \"{$file}\" is not a file", 'create the file');

                continue;
            }

            if ($file !== null) {
                Route::middleware(EnsureGameIsVisible::class.':'.$key)->group($file);
            }
        }
    }

    /**
     * Whether the user, or a guest, may see the game with the key. Everyone sees a released game, only a user with
     * beta access a beta game, and only an admin a game in closed beta. Nobody sees a game whose manifest is missing or
     * cannot be read.
     */
    public function isVisibleTo(string $key, ?User $user): bool
    {
        return in_array($key, $this->visibleKeys($user), true);
    }

    /**
     * Get the key of every game that the user, or a guest, may see. When several manifests hold a key, all of them must
     * allow the user, so a copied key never opens a hidden game.
     *
     * @return list<string>
     */
    public function visibleKeys(?User $user): array
    {
        $isVisible = [];

        foreach ($this->readableManifests() as $manifest) {
            $key = null;

            try {
                $key = $manifest->key();
                $isAllowed = match ($manifest->stage()) {
                    GameStage::Released => true,
                    GameStage::Beta => $user?->has_beta_access === true,
                    GameStage::ClosedBeta => $user?->role === Role::Admin,
                };
                $isVisible[$key] = $isAllowed && ($isVisible[$key] ?? true);
            } catch (Throwable $exception) {
                self::warn($manifest::class, 'manifest.error', $exception::class.' while reading the key or the stage', 'make every manifest method return its value', $exception);

                if ($key !== null) {
                    $isVisible[$key] = false;
                }
            }
        }

        // PHP turns an array key of digits into an integer.
        return array_map(strval(...), array_keys(array_filter($isVisible)));
    }

    /**
     * Get the games that every visitor may see and open, in the order of the catalog.
     *
     * @return Collection<int, BoardGame>
     */
    public function publicGames(): Collection
    {
        return BoardGame::query()->visibleTo(null)->orderBy('id')->get()
            ->filter(fn (BoardGame $game) => $this->frontPage($game) !== null)
            ->values();
    }

    /**
     * Get the avatars of every game that the user, or a guest, may see: the English label by avatar key. A game whose
     * avatars cannot be read is logged and skipped.
     *
     * @return array<string, string>
     */
    public function avatars(?User $user): array
    {
        $visibleKeys = $this->visibleKeys($user);
        $avatars = [];

        foreach ($this->readableManifests() as $manifest) {
            try {
                if (in_array($manifest->key(), $visibleKeys, true)) {
                    $avatars += $manifest->avatars();
                }
            } catch (Throwable $exception) {
                self::warn($manifest::class, 'manifest.error', $exception::class.' while reading the key or the avatars', 'make every manifest method return its value', $exception);
            }
        }

        return $avatars;
    }

    /**
     * Get the manifest of the game with the key. A manifest that cannot be built or keyed is logged and skipped, so one
     * broken game never hides another.
     *
     * @throws UnknownGame When no configured game has the key.
     */
    public function forKey(string $key): GameManifest
    {
        foreach ($this->readableManifests() as $manifest) {
            try {
                if ($manifest->key() === $key) {
                    return $manifest;
                }
            } catch (Throwable $exception) {
                self::warn($manifest::class, 'manifest.error', $exception::class.' while reading the key', 'make every manifest method return its value', $exception);
            }
        }

        throw new UnknownGame($key);
    }

    /**
     * Whether the team of the game shares the result. A game that cannot be read counts as ranked.
     */
    public function hasSharedResult(string $key): bool
    {
        $class = $this->classOf($key);

        return $class !== null && is_a($class, SharesResult::class, true);
    }

    /**
     * Whether the people in a match of the game may write to each other. A game that cannot be read has no chat.
     */
    public function hasChat(string $key): bool
    {
        $class = $this->classOf($key);

        return $class !== null && is_a($class, HasChat::class, true);
    }

    /**
     * Get the description of the game with the key from lang/<locale>/games.php in the visitor's own language, or else
     * the English sentence.
     */
    public function description(string $key, string $english): string
    {
        $line = "games.{$key}";

        return Lang::has($line, fallback: false) ? Lang::string($line) : $english;
    }

    /**
     * Get the address of the game's front page: the GET route `<slug>.show` at `games/<slug>`. Null, and a warning, when
     * the game has none.
     */
    public function frontPage(BoardGame $game): ?string
    {
        return $this->address($game, 'show', [], "no GET route \"{$game->slug}.show\" without parameters");
    }

    /**
     * Get the address of a match or a room: the GET route `<slug>.<name>` under `games/<slug>/`, such as `matches.show`,
     * with the value as its one required parameter. Null, and a warning, when the game has none.
     */
    public function pageFor(BoardGame $game, string $name, string $value): ?string
    {
        return $this->address($game, $name, [$value], "no GET route \"{$game->slug}.{$name}\" under \"games/{$game->slug}/\" with exactly one parameter");
    }

    /**
     * Get the address of the game's route when it has this many required parameters. The URI is checked too, because a
     * platform route can have the same name.
     *
     * @param  list<string>  $parameters
     */
    private function address(BoardGame $game, string $name, array $parameters, string $problem): ?string
    {
        $class = $this->classOf($game->key);

        if ($class === null) {
            self::warnOnce($game->key, "routes.{$name}", 'no manifest that can be read has this key', 'register it in config/games.php and make every manifest method return its value');

            return null;
        }

        $route = Route::getRoutes()->getByName("{$game->slug}.{$name}");
        $frontUri = "games/{$game->slug}";

        $answersGet = $route !== null && in_array('GET', $route->methods(), true);
        $isOfGame = $route !== null && ($parameters === [] ? $route->uri() === $frontUri : str_starts_with($route->uri(), "{$frontUri}/"));
        $required = $route === null ? [] : array_diff($route->parameterNames(), array_keys($route->getOptionalParameterNames()));

        if (! $answersGet || ! $isOfGame || count($required) !== count($parameters)) {
            self::warnOnce($class, "routes.{$name}", $problem, "add it to the game's routes file, see docs/adding-a-game.md");

            return null;
        }

        try {
            return route("{$game->slug}.{$name}", $parameters);
        } catch (UrlGenerationException) {
            self::warnOnce($class, "routes.{$name}", "GET route \"{$game->slug}.{$name}\" gives no address for the value", 'give it one parameter and no optional one, and a value that is not empty, see docs/adding-a-game.md');

            return null;
        }
    }

    /**
     * Get the class of the manifest with the key. It logs nothing about other games, unlike forKey(): it is asked for
     * every address on a page. What a manifest throws is left out on purpose, because readableManifests() logs it.
     */
    private function classOf(string $key): ?string
    {
        foreach ($this->classes() as $class) {
            try {
                $manifest = $this->container->make($class);

                if ($manifest instanceof GameManifest && $manifest->key() === $key) {
                    return $class;
                }
            } catch (Throwable) {
                continue;
            }
        }

        return null;
    }

    /**
     * Log an address that cannot be given, once in a request. Static, so that once() remembers it across instances.
     */
    private static function warnOnce(string $subject, string $code, string $problem, string $fix): void
    {
        once(fn () => Log::warning("[{$code}] {$subject}: {$problem}. Fix: {$fix}", ['class' => $subject]));
    }

    /**
     * Log a manifest that cannot be read, once in a request, in the form of games:sync:
     * `[<code>] <class>: <problem>. Fix: <change>.`
     */
    private static function warn(string $class, string $code, string $problem, string $fix, ?Throwable $exception = null): void
    {
        // Not once() on the log itself, as above: each read throws a new exception, which would make it another call.
        $logged = once(fn (): stdClass => new stdClass);
        $key = "{$class} {$code} {$problem}";

        if (isset($logged->{$key})) {
            return;
        }

        $logged->{$key} = true;
        Log::warning("[{$code}] {$class}: {$problem}. Fix: {$fix}. games:sync rejects this deploy.", array_filter(['class' => $class, 'exception' => $exception]));
    }
}
