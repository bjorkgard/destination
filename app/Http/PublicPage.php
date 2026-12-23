<?php

namespace App\Http;

/**
 * What a public page tells search engines and link previews about itself: the line about the game, or its own
 * description, and the still of the city at dusk, the picture that a shared flight without its own falls back to.
 */
class PublicPage
{
    /**
     * Get the og view data of the page, titled as its document title is.
     *
     * @return array{title: string, description: string, url: string, image: string, width: int, height: int}
     */
    public static function og(string $title, ?string $description = null): array
    {
        return [
            'title' => $title.' - '.config('app.name'),
            'description' => $description ?? __('Claim tram and ferry routes across the city. Play friends or bots, right in your browser.'),
            'url' => url()->current(),
            'image' => url('/city/dusk-wide.webp'),
            'width' => 1600,
            'height' => 900,
        ];
    }
}
