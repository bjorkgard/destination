<?php

use Dom\HTMLDocument;

/** The sizes in the file itself, written as in a link: "16x16 32x32", or "any" for a square SVG. */
function iconSizes(string $file): string
{
    if (! is_file($file)) {
        return 'no file';
    }

    $bytes = (string) file_get_contents($file);

    if (str_ends_with($file, '.svg')) {
        preg_match('/viewBox="0 0 (\d+) (\d+)"/', $bytes, $box);

        return $box === [] ? 'no viewBox' : ($box[1] === $box[2] ? 'any' : "{$box[1]}x{$box[2]}");
    }

    if (str_ends_with($file, '.ico')) {
        // Six bytes with the number of pictures, then sixteen for each. A side of 0 means 256.
        $sides = array_map(
            fn (string $entry): string => (ord($entry[0]) ?: 256).'x'.(ord($entry[1]) ?: 256),
            str_split(substr($bytes, 6, 16 * unpack('v', $bytes, 4)[1]), 16),
        );

        return implode(' ', $sides);
    }

    [$width, $height] = getimagesizefromstring($bytes) ?: ['no', 'picture'];

    return "{$width}x{$height}";
}

/** @return list<string> The viewBox and each shape with its attributes, however the file breaks its lines. */
function drawnShapes(string $file): array
{
    preg_match_all('/viewBox="[^"]*"|<(?!svg)[a-z]+\b[^<>]*>/', projectFile($file), $shapes);

    return preg_replace(['/\s+/', '/ ?\/>/'], [' ', '/>'], $shapes[0]);
}

it('has every icon of the head and the manifest at its stated size', function () {
    $html = $this->withoutVite()->get(route('login'))->assertOk()->getContent();
    $head = HTMLDocument::createFromString($html, LIBXML_NOERROR);
    $manifestLink = $head->querySelector('link[rel=manifest]')?->getAttribute('href');

    expect($manifestLink)->toBe('/site.webmanifest');

    $manifest = json_decode(projectFile("public{$manifestLink}"), true, flags: JSON_THROW_ON_ERROR);
    $stated = array_column($manifest['icons'], 'sizes', 'src');

    foreach ($head->querySelectorAll('link[rel=icon], link[rel=apple-touch-icon]') as $link) {
        $stated[$link->getAttribute('href')] = $link->getAttribute('sizes');
    }

    $wrong = [];

    foreach ($stated as $icon => $sizes) {
        $found = iconSizes(public_path($icon));

        if ($found !== $sizes) {
            $wrong[] = "public{$icon}: stated {$sizes}, found {$found}";
        }
    }

    expect($wrong)->toBe([]);
    expect(array_keys($stated))->toEqualCanonicalizing([
        '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png',
        '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
    ]);
});

it('draws the same logo in the app as in the browser tab', function () {
    expect(drawnShapes('resources/js/components/app-logo-icon.tsx'))->toBe(drawnShapes('public/favicon.svg'));
});
