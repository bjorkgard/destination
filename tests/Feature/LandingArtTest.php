<?php

use App\Enums\GameStage;
use App\Games\Contracts\GameManifest;
use App\Games\GameRegistry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\ConfigurableGame;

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
    // The database went with the former application, and the preview asks it which games are published.
    $this->artisan('migrate', ['--force' => true])->assertSuccessful();
    $site = 'https://'.parse_url(config('app.url'), PHP_URL_HOST);

    // Shows that the site itself answers there.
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

/**
 * The slug of every game with a landing folder, complete or not. Not by resource_path(), which a dataset does not have yet.
 *
 * @return list<string>
 */
function sceneSlugs(): array
{
    return array_map(basename(...), array_map(dirname(...), glob(dirname(__DIR__, 2).'/resources/games/*/landing')));
}

/** @return array<string, mixed> One of the JSON files of a scene. */
function sceneData(string $slug, string $file): array
{
    return File::json(resource_path("games/{$slug}/landing/{$file}.json"), JSON_THROW_ON_ERROR);
}

/**
 * Every file of the scenes of the registered games that are published, or of those that are not. Drafts are local files
 * that git ignores.
 *
 * @return array<string, list<string>> By slug.
 */
function sceneFilesOf(bool $isPublished): array
{
    return collect(app(GameRegistry::class)->manifests())
        ->filter(fn (GameManifest $manifest) => ($manifest->stage() === GameStage::Released) === $isPublished)
        ->mapWithKeys(fn (GameManifest $manifest) => [$manifest->slug() => array_values(array_filter(
            array_map('basename', [
                ...glob(resource_path("games/{$manifest->slug()}/landing/*")),
                ...glob(public_path("landing/{$manifest->slug()}/*")),
            ]),
            fn (string $file): bool => ! str_starts_with($file, 'draft-'),
        ))])
        ->all();
}

/** @return list<string> The names of the files and folders of a whole scene. */
function wholeSceneFiles(): array
{
    return [
        'credits.en.md', 'credits.sv.md', 'crops.json', 'layer.json', 'stills.json',
        'layer',
        'table-tall-1080.avif', 'table-tall-1080.webp',
        'table-tall-720.avif', 'table-tall-720.webp',
        'table-wide-1280.avif', 'table-wide-1280.webp',
        'table-wide-2560.avif', 'table-wide-2560.webp',
    ];
}

dataset('scenes', fn () => sceneSlugs());

/** The still, its width and height, and the most bytes of its AVIF. A WebP may have 25% more. */
dataset('landing stills', [
    'wide 1280' => ['wide', 1280, 720, 130_000],
    'wide 2560' => ['wide', 2560, 1440, 260_000],
    'tall 720' => ['tall', 720, 1280, 90_000],
    'tall 1080' => ['tall', 1080, 1920, 160_000],
]);

it('has a whole scene of every published game', function () {
    $published = sceneFilesOf(isPublished: true);

    expect($published)->toHaveKey('destination-goteborg');
    foreach ($published as $slug => $files) {
        // The tests below check the pictures of every scene that has a folder.
        expect($files)->toEqualCanonicalizing(wholeSceneFiles(), $slug);
    }
});

it('has no file of a scene of a game that is not published, because the pictures and built files are public', function () {
    $folders = [...sceneSlugs(), ...array_map('basename', glob(public_path('landing/*'), GLOB_ONLYDIR))];

    expect(array_filter(sceneFilesOf(isPublished: false)))->toBe([])
        // Also a game that config/games.php does not name is not published.
        ->and(array_values(array_diff($folders, array_keys(sceneFilesOf(isPublished: true)))))->toBe([]);
});

it('finds the scene of a game that is not published', function (GameStage $stage) {
    config(['games.manifests' => [ConfigurableGame::class]]);
    app()->instance(ConfigurableGame::class, new ConfigurableGame(slug: 'destination-goteborg', stage: $stage));

    expect(sceneFilesOf(isPublished: false)['destination-goteborg'])->toEqualCanonicalizing(wholeSceneFiles());
})->with(['beta' => GameStage::Beta, 'closed beta' => GameStage::ClosedBeta]);

it('has exactly one scene to show while no game is published', function () {
    $fallbacks = array_filter(sceneSlugs(), fn (string $slug) => sceneData($slug, 'stills')['isFallback'] ?? false);

    expect($fallbacks)->toHaveCount(1);
});

it('has landing pictures only in the folder of a scene', function () {
    // Drafts are local files that git ignores.
    $files = array_filter(
        array_map('basename', glob(public_path('landing/*'))),
        fn (string $file): bool => ! str_starts_with($file, 'draft-'),
    );

    expect(array_values($files))->toBe(sceneSlugs());
});

it('has the eight landing pictures and nothing else', function (string $slug) {
    $files = array_filter(
        array_map('basename', glob(public_path("landing/{$slug}/*"))),
        fn (string $file): bool => ! str_starts_with($file, 'draft-'),
    );

    expect(array_values($files))->toBe([
        // The folder with the pieces of the moving layer.
        'layer',
        'table-tall-1080.avif', 'table-tall-1080.webp',
        'table-tall-720.avif', 'table-tall-720.webp',
        'table-wide-1280.avif', 'table-wide-1280.webp',
        'table-wide-2560.avif', 'table-wide-2560.webp',
    ]);
})->with('scenes');

it('gives the landing pictures an address that changes with them', function (string $slug) {
    $files = glob(public_path("landing/{$slug}/table-*"));

    // resources/art/landing/encode.py writes it.
    expect(sceneData($slug, 'stills')['version'])
        ->toBe(substr(hash('sha256', implode('', array_map(file_get_contents(...), $files))), 0, 8));
})->with('scenes');

it('keeps each landing picture at its size and within its bytes', function (string $slug, string $still, int $width, int $height, int $limit) {
    $file = public_path("landing/{$slug}/table-{$still}-{$width}");

    // Reads the header only, so it also works for AVIF, which PHP cannot decode here.
    expect(array_slice(getimagesize("{$file}.avif"), 0, 2))->toBe([$width, $height]);
    expect(array_slice(getimagesize("{$file}.webp"), 0, 2))->toBe([$width, $height]);
    expect(filesize("{$file}.avif"))->toBeLessThanOrEqual($limit);
    expect(filesize("{$file}.webp"))->toBeLessThanOrEqual($limit * 1.25);
})->with('scenes')->with('landing stills');

it('publishes no EXIF or XMP with a landing picture', function (string $slug, string $still, int $width, int $height, int $limit, string $format) {
    // How the two formats name the parts that hold them.
    preg_match_all('/EXIF|Exif|XMP |rdf\+xml/', file_get_contents(public_path("landing/{$slug}/table-{$still}-{$width}.{$format}")), $found);

    expect($found[0])->toBe([]);
})->with('scenes')->with('landing stills')->with(['avif', 'webp']);

it('keeps the text on a landing picture readable on its brightest pixel', function (string $slug, string $still, int $width, int $height) {
    [$left, $top, $right, $bottom] = sceneData($slug, 'crops')[$still]['text'];
    preg_match('/^\.dark \{[^}]*?--ink: #([\da-f]{6});/m', file_get_contents(resource_path('css/app.css')), $ink);
    $image = imagecreatefromwebp(public_path("landing/{$slug}/table-{$still}-{$width}.webp"));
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
})->with('scenes')->with('landing stills');

// PHP cannot decode AVIF here, so resources/art/landing/layer.py measures the readable text on the layer's tables.

/** The size, its width and height, and the most bytes of its pieces together. */
dataset('landing layer sizes', [
    'wide 1280' => ['wide-1280', 1280, 720, 400_000],
    'wide 2560' => ['wide-2560', 2560, 1440, 550_000],
    'tall 720' => ['tall-720', 720, 1280, 400_000],
    'tall 1080' => ['tall-1080', 1080, 1920, 400_000],
]);

it('has the pieces that the moving layer names, the same in each size, and nothing else', function (string $slug) {
    $sizes = array_map(fn (array $layer): array => array_keys($layer['pieces']), sceneData($slug, 'layer')['sizes']);
    $pieces = $sizes['wide-1280'];
    $files = collect($sizes)->flatMap(fn (array $names, string $size): array => array_map(fn (string $name): string => "{$size}-{$name}.avif", $names));

    // The order in which they are laid.
    expect($pieces[0])->toBe('table')
        ->and($sizes)->toBe(['wide-1280' => $pieces, 'wide-2560' => $pieces, 'tall-720' => $pieces, 'tall-1080' => $pieces])
        ->and(array_map('basename', glob(public_path("landing/{$slug}/layer/*"))))->toEqualCanonicalizing($files->all());
})->with('scenes');

it('gives the pieces of the moving layer an address that changes with them', function (string $slug) {
    $files = glob(public_path("landing/{$slug}/layer/*.avif"));

    // resources/art/landing/layer.py writes it.
    expect(sceneData($slug, 'layer')['version'])
        ->toBe(substr(hash('sha256', implode('', array_map(file_get_contents(...), $files))), 0, 8));
})->with('scenes');

it('measures how large the objects are drawn on a piece that has a width', function (string $slug, string $size) {
    $layer = sceneData($slug, 'layer');
    $across = array_column($layer['sizes'][$size]['pieces'][$layer['measure']]['outline'] ?? [], 0);

    expect($across)->not->toBeEmpty()
        ->and(max($across) - min($across))->toBeGreaterThan(0);
})->with('scenes')->with('landing layer sizes');

it('keeps each piece of the moving layer at its size and inside its picture', function (string $slug, string $size, int $width, int $height) {
    $layer = sceneData($slug, 'layer')['sizes'][$size];

    expect($layer['size'])->toBe([$width, $height]);
    expect($layer['pieces']['table'])->toBe(['left' => 0, 'top' => 0, 'width' => $width, 'height' => $height]);
    foreach ($layer['pieces'] as $name => $piece) {
        expect(array_slice(getimagesize(public_path("landing/{$slug}/layer/{$size}-{$name}.avif")), 0, 2))
            ->toBe([$piece['width'], $piece['height']], $name);
        expect(min($piece['left'], $piece['top']))->toBeGreaterThanOrEqual(0, $name);
        expect($piece['left'] + $piece['width'])->toBeLessThanOrEqual($width, $name);
        expect($piece['top'] + $piece['height'])->toBeLessThanOrEqual($height, $name);
    }
})->with('scenes')->with('landing layer sizes');

it('keeps the pieces of each size of the moving layer within their bytes together', function (string $slug, string $size, int $width, int $height, int $limit) {
    $bytes = array_map(filesize(...), glob(public_path("landing/{$slug}/layer/{$size}-*.avif")));

    expect(array_sum($bytes))->toBeGreaterThan(0)->toBeLessThanOrEqual($limit);
})->with('scenes')->with('landing layer sizes');

it('publishes no EXIF or XMP with a piece of the moving layer', function (string $slug, string $size) {
    $files = glob(public_path("landing/{$slug}/layer/{$size}-*.avif"));

    expect($files)->not->toBeEmpty();
    foreach ($files as $file) {
        expect(preg_match('/Exif|rdf\+xml/', file_get_contents($file)))->toBe(0, basename($file));
    }
})->with('scenes')->with('landing layer sizes');
