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
     * Get the manifest of the game with the key. A manifest that cannot be built or keyed is logged and skipped, so one
     * broken game never hides another.
     *
     * @throws UnknownGame When no configured game has the key.
     */
    public function forKey(string $key): GameManifest
    {
        foreach ($this->classes() as $class) {
            try {
                $manifest = $this->container->make($class);

                if (! $manifest instanceof GameManifest) {
                    throw new UnexpectedValueException("{$class} does not implement ".GameManifest::class.'.');
                }

                if ($manifest->key() === $key) {
                    return $manifest;
                }
            } catch (Throwable $exception) {
                Log::warning("The game manifest {$class} could not be read.", ['class' => $class, 'exception' => $exception]);
            }
        }

        throw new UnknownGame($key);
    }
}
