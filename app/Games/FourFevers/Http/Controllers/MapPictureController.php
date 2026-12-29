<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Http\Controllers\Controller;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * The drawing on the map. It is not in the public build while the game is beta.
 */
class MapPictureController extends Controller
{
    /** The name of each picture and its type, which not every server knows for AVIF. */
    public const array TYPES = [
        'map-1200.avif' => 'image/avif',
        'map-1200.webp' => 'image/webp',
        'map-2400.avif' => 'image/avif',
        'map-2400.webp' => 'image/webp',
    ];

    /**
     * Send one of the pictures. Its address changes with the file, so the browser may keep it for a year.
     */
    public function show(string $file): BinaryFileResponse
    {
        return response()->file(self::path($file), ['Content-Type' => self::TYPES[$file]])
            ->setCache(['private' => true, 'max_age' => 31536000, 'immutable' => true]);
    }

    /**
     * Get the addresses for the page, each with a short hash of its file.
     *
     * @return array{avif: array{small: string, large: string}, webp: array{small: string, large: string}}
     */
    public static function addresses(): array
    {
        $address = fn (string $file): string => route('four-fevers.map-pictures.show', [
            'file' => $file,
            'v' => substr((string) hash_file('xxh128', self::path($file)), 0, 8),
        ], absolute: false);

        return [
            'avif' => ['small' => $address('map-1200.avif'), 'large' => $address('map-2400.avif')],
            'webp' => ['small' => $address('map-1200.webp'), 'large' => $address('map-2400.webp')],
        ];
    }

    private static function path(string $file): string
    {
        return resource_path("games/four-fevers/{$file}");
    }
}
