<?php

namespace App\Http;

use Illuminate\Support\Facades\File;

/**
 * The tables that the landing page can show, one for each game. A game has one when its folder has landing/stills.json.
 * The server chooses, and the first screen and the page itself print the same scene.
 */
class LandingScenes
{
    private readonly string $games;

    public function __construct(?string $games = null)
    {
        $this->games = $games ?? resource_path('games');
    }

    /**
     * Get the slugs of the games that have a scene, in the given order. When none has, it is the one game whose scene is
     * marked as the fallback, never just any that is found, since that game may be hidden.
     *
     * @param  iterable<string>  $slugs
     * @return non-empty-list<string>
     */
    public function of(iterable $slugs): array
    {
        return array_values(array_intersect([...$slugs], $this->all())) ?: [$this->fallback()];
    }

    /**
     * Get what the page needs to draw the scene of the game: the attributes of each source of the picture in their order,
     * the one picture for a browser or a link preview that takes only one, and the places in each still for landing.css.
     *
     * @return array{slug: string, sources: list<array{media: ?string, type: string, srcset: string, sizes: string}>, image: string, places: array<string, int|float>}
     */
    public function props(string $slug): array
    {
        ['version' => $version, 'sources' => $stills] = $this->read($slug, 'stills');
        // It has the version, so that no cache shows a former picture.
        $address = fn (string $still, int $width, string $format): string => "/landing/{$slug}/table-{$still}-{$width}.{$format}?v={$version}";
        $sources = [];

        foreach ($stills as ['media' => $media, 'still' => $still, 'widths' => $widths, 'sizes' => $sizes]) {
            foreach (['avif', 'webp'] as $format) {
                $sources[] = [
                    'media' => $media,
                    'type' => "image/{$format}",
                    'srcset' => implode(', ', array_map(fn (int $width): string => $address($still, $width, $format)." {$width}w", $widths)),
                    'sizes' => $sizes,
                ];
            }
        }

        return [
            'slug' => $slug,
            'sources' => $sources,
            'image' => $address('wide', 1280, 'webp'),
            'places' => $this->places($slug),
        ];
    }

    /**
     * Get the credits, in Markdown, of the scenes of these games and of the fallback, each once.
     *
     * @param  iterable<string>  $slugs
     */
    public function credits(iterable $slugs, string $locale): string
    {
        return implode("\n", array_map(
            fn (string $slug): string => File::get($this->path($slug, "credits.{$locale}.md")),
            array_unique([...$this->of($slugs), $this->fallback()]),
        ));
    }

    /**
     * Get the custom properties that give landing.css the places in each still.
     *
     * @return array<string, int|float>
     */
    private function places(string $slug): array
    {
        $places = [];

        foreach ($this->read($slug, 'crops') as $still => $zones) {
            foreach ($zones as $zone => $edges) {
                foreach (array_combine(['left', 'top', 'right', 'bottom'], $edges) as $edge => $share) {
                    $places["--{$still}-{$zone}-{$edge}"] = $share;
                }
            }
        }

        return $places;
    }

    private function fallback(): string
    {
        return collect($this->all())->sole(fn (string $slug): bool => $this->read($slug, 'stills')['isFallback'] ?? false);
    }

    /**
     * Get the slug of every game that has a scene, also of a hidden game.
     *
     * @return list<string>
     */
    private function all(): array
    {
        return array_values(array_map(fn (string $file): string => basename(dirname($file, 2)), File::glob($this->path('*', 'stills.json'))));
    }

    /** @return array<string, mixed> */
    private function read(string $slug, string $file): array
    {
        return File::json($this->path($slug, "{$file}.json"), JSON_THROW_ON_ERROR);
    }

    private function path(string $slug, string $file): string
    {
        return "{$this->games}/{$slug}/landing/{$file}";
    }
}
