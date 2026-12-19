<?php

namespace App\Games;

use App\Games\Contracts\GameManifest;
use Illuminate\Contracts\Container\Container;
use Illuminate\Support\Facades\Log;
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
                    $this->warn($class, 'class.missing', "class \"{$class}\" does not exist", 'check the class name in config/games.php');

                    continue;
                }

                $manifest = $this->container->make($class);
            } catch (Throwable $exception) {
                $this->warn($class, 'class.unresolvable', "class \"{$class}\" cannot be built by the container", 'give the manifest a constructor without required values', $exception);

                continue;
            }

            if (! $manifest instanceof GameManifest) {
                $this->warn($class, 'class.contract', "class \"{$class}\" does not implement ".GameManifest::class, 'implement the contract');

                continue;
            }

            $manifests[] = $manifest;
        }

        return $manifests;
    }

    /**
     * Get the routes file of every readable game that has one. A file that cannot be given is logged and skipped.
     *
     * @return list<string>
     */
    public function routeFiles(): array
    {
        $files = [];

        foreach ($this->readableManifests() as $manifest) {
            try {
                $file = $manifest->routesFile();
            } catch (Throwable $exception) {
                $this->warn($manifest::class, 'manifest.error', $exception::class.' while reading the routes file', 'make every manifest method return its value', $exception);

                continue;
            }

            if ($file !== null && ! is_file($file)) {
                $this->warn($manifest::class, 'routes.missing', "routes \"{$file}\" is not a file", 'create the file or return null from routesFile()');

                continue;
            }

            if ($file !== null) {
                $files[] = $file;
            }
        }

        return $files;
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
                $this->warn($manifest::class, 'manifest.error', $exception::class.' while reading the key', 'make every manifest method return its value', $exception);
            }
        }

        throw new UnknownGame($key);
    }

    /**
     * Log a manifest that cannot be read, in the form of games:sync: `[<code>] <class>: <problem>. Fix: <change>.`
     */
    private function warn(string $class, string $code, string $problem, string $fix, ?Throwable $exception = null): void
    {
        Log::warning("[{$code}] {$class}: {$problem}. Fix: {$fix}. games:sync rejects this deploy.", array_filter(['class' => $class, 'exception' => $exception]));
    }
}
