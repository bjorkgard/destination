<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Http\Controllers\Controller;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * The picture of the board, and the sheets that its 3D objects and the drawings on the cards are cut out of. They are not
 * in the public build while the game is beta.
 */
class MapPictureController extends Controller
{
    /** The name of each picture and its type, which not every server knows for AVIF. */
    public const array TYPES = [
        'map-small.avif' => 'image/avif',
        'map-small.webp' => 'image/webp',
        'map-large.avif' => 'image/avif',
        'map-large.webp' => 'image/webp',
        'objects.avif' => 'image/avif',
        'objects.webp' => 'image/webp',
        'cards.avif' => 'image/avif',
        'cards.webp' => 'image/webp',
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
     * Get the address of one of the pictures, with a short hash of its file.
     */
    public static function address(string $file): string
    {
        return route('four-fevers.map-pictures.show', [
            'file' => $file,
            'v' => substr((string) hash_file('xxh128', self::path($file)), 0, 8),
        ], absolute: false);
    }

    /**
     * Get the addresses of the picture of the board in both formats and sizes.
     *
     * @return array{avif: array{small: string, large: string}, webp: array{small: string, large: string}}
     */
    public static function addresses(): array
    {
        return [
            'avif' => ['small' => self::address('map-small.avif'), 'large' => self::address('map-large.avif')],
            'webp' => ['small' => self::address('map-small.webp'), 'large' => self::address('map-large.webp')],
        ];
    }

    private static function path(string $file): string
    {
        return resource_path("games/four-fevers/{$file}");
    }
}
