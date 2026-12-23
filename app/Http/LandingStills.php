<?php

namespace App\Http;

use Illuminate\Support\Facades\File;

/**
 * The picture of the landing page for what the server writes: the first screen and the link preview. The page reads the
 * same files, in resources/js/components/landing/stills.ts.
 */
class LandingStills
{
    /**
     * Get the attributes of each source of the picture, in their order.
     *
     * @return list<array{media: ?string, type: string, srcset: string, sizes: string}>
     */
    public static function sources(): array
    {
        $sources = [];

        foreach (self::stills()['sources'] as ['media' => $media, 'still' => $still, 'widths' => $widths, 'sizes' => $sizes]) {
            foreach (['avif', 'webp'] as $format) {
                $sources[] = [
                    'media' => $media,
                    'type' => "image/{$format}",
                    'srcset' => implode(', ', array_map(fn (int $width): string => self::address($still, $width, $format)." {$width}w", $widths)),
                    'sizes' => $sizes,
                ];
            }
        }

        return $sources;
    }

    /**
     * Get the address of a file. It has the version, so that no cache shows a former picture.
     */
    public static function address(string $still, int $width, string $format): string
    {
        return "/landing/table-{$still}-{$width}.{$format}?v=".self::stills()['version'];
    }

    /**
     * Get the style of the hero that gives landing.css the places in each still.
     */
    public static function places(): string
    {
        $places = '';

        foreach (File::json(resource_path('art/landing/crops.json'), JSON_THROW_ON_ERROR) as $still => $zones) {
            foreach ($zones as $zone => $edges) {
                foreach (array_combine(['left', 'top', 'right', 'bottom'], $edges) as $edge => $share) {
                    $places .= "--{$still}-{$zone}-{$edge}:{$share};";
                }
            }
        }

        return $places;
    }

    /**
     * Get the version, and the sources with their media, still, widths and sizes.
     *
     * @return array<string, mixed>
     */
    private static function stills(): array
    {
        return once(fn (): array => File::json(resource_path('art/landing/stills.json'), JSON_THROW_ON_ERROR));
    }
}
