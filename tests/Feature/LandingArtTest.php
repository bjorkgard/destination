<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;

afterEach(function () {
    unset($_SERVER['APP_ENV']);
    // TrustHosts sets them on the request class, which outlives the application.
    Request::setTrustedHosts([]);
});

it('shows the landing preview only where the site is developed or tested', function (string $environment, bool $isShown) {
    // The routes are chosen when the application starts, as on the server.
    $_SERVER['APP_ENV'] = $environment;
    $this->refreshApplication();
    $this->withoutVite();
    $site = 'https://'.parse_url(config('app.url'), PHP_URL_HOST);

    // A page without data, since the database went with the application, shows that the site itself answers there.
    $this->get("{$site}/privacy")->assertOk();
    $this->get("{$site}/dev/landing")->assertStatus($isShown ? 200 : 404);
    expect(Route::has('dev.landing'))->toBe($isShown);
})->with([
    'testing' => ['testing', true],
    'local' => ['local', true],
    'staging' => ['staging', false],
    'production' => ['production', false],
]);

it('shows the landing preview in the evening and in the language of the address', function (string $query, string $locale) {
    $this->withoutVite();

    $this->withUnencryptedCookie('appearance', 'light')
        ->get("/dev/landing{$query}", ['Accept-Language' => 'sv'])
        ->assertOk()
        ->assertSee("<html lang=\"{$locale}\" class=\"dark\">", false)
        ->assertInertia(fn (Assert $page) => $page
            ->component('dev/landing')
            ->where('pageAppearance', 'dark')
            ->where('locale', $locale)
            ->where('translations.locale', $locale));
})->with([
    'the address' => ['?language=en', 'en'],
    'no language' => ['', 'sv'],
    'an unknown language' => ['?language=xx', 'sv'],
    'not a word' => ['?language[]=en', 'sv'],
]);

it('builds without the routes that production does not have', function () {
    foreach (glob(resource_path('js/pages/dev/*.tsx')) as $page) {
        expect(file_get_contents($page))->not->toContain('@/routes/dev');
    }
});

/** The still, its width and height, and the most bytes of its AVIF. A WebP may have 25% more. */
dataset('landing stills', [
    'wide 1280' => ['wide', 1280, 720, 130_000],
    'wide 2560' => ['wide', 2560, 1440, 260_000],
    'tall 720' => ['tall', 720, 1280, 90_000],
    'tall 1080' => ['tall', 1080, 1920, 160_000],
]);

it('has the eight landing pictures and nothing else', function () {
    // Drafts are local files that git ignores.
    $files = array_filter(
        array_map('basename', glob(public_path('landing/*'))),
        fn (string $file): bool => ! str_starts_with($file, 'draft-'),
    );

    expect(array_values($files))->toBe([
        'table-tall-1080.avif', 'table-tall-1080.webp',
        'table-tall-720.avif', 'table-tall-720.webp',
        'table-wide-1280.avif', 'table-wide-1280.webp',
        'table-wide-2560.avif', 'table-wide-2560.webp',
    ]);
});

it('gives the landing pictures an address that changes with them', function () {
    $files = glob(public_path('landing/table-*'));

    // resources/art/landing/encode.py writes it.
    expect(json_decode(file_get_contents(resource_path('art/landing/stills.json')), true)['version'])
        ->toBe(substr(hash('sha256', implode('', array_map(file_get_contents(...), $files))), 0, 8));
});

it('keeps each landing picture at its size and within its bytes', function (string $still, int $width, int $height, int $limit) {
    $file = public_path("landing/table-{$still}-{$width}");

    // Reads the header only, so it also works for AVIF, which PHP cannot decode here.
    expect(array_slice(getimagesize("{$file}.avif"), 0, 2))->toBe([$width, $height]);
    expect(array_slice(getimagesize("{$file}.webp"), 0, 2))->toBe([$width, $height]);
    expect(filesize("{$file}.avif"))->toBeLessThanOrEqual($limit);
    expect(filesize("{$file}.webp"))->toBeLessThanOrEqual($limit * 1.25);
})->with('landing stills');

it('publishes no EXIF or XMP with a landing picture', function (string $still, int $width, int $height, int $limit, string $format) {
    // How the two formats name the parts that hold them.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents(public_path("landing/table-{$still}-{$width}.{$format}")), $found);

    expect($found[0])->toBe([]);
})->with('landing stills')->with(['avif', 'webp']);

it('keeps the text on a landing picture readable on its brightest pixel', function (string $still, int $width, int $height) {
    [$left, $top, $right, $bottom] = json_decode(file_get_contents(resource_path('art/landing/crops.json')), true)[$still]['text'];
    preg_match('/^\.dark \{[^}]*?--ink: #([\da-f]{6});/m', file_get_contents(resource_path('css/app.css')), $ink);
    $image = imagecreatefromwebp(public_path("landing/table-{$still}-{$width}.webp"));
    // WCAG 2.2.
    $luminance = fn (int $colour): float => array_sum(array_map(
        fn (int $shift, float $weight): float => $weight * (($channel = ($colour >> $shift & 255) / 255) <= 0.04045 ? $channel / 12.92 : (($channel + 0.055) / 1.055) ** 2.4),
        [16, 8, 0],
        [0.2126, 0.7152, 0.0722],
    ));

    $colours = [];
    for ($y = (int) ($top * $height); $y < ceil($bottom * $height); $y++) {
        for ($x = (int) ($left * $width); $x < ceil($right * $width); $x++) {
            $colours[imagecolorat($image, $x, $y)] = true;
        }
    }
    $brightest = max(array_map($luminance, array_keys($colours)));

    expect(($luminance(hexdec($ink[1])) + 0.05) / ($brightest + 0.05))->toBeGreaterThanOrEqual(4.5);
})->with('landing stills');
