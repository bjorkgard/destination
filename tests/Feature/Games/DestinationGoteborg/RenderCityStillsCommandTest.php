<?php

use App\Games\DestinationGoteborg\Console\RenderCityStills;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;

/** The front page as a server answers it, with this still. */
function frontPageWith(?string $still): string
{
    return '<script data-page="app" type="application/json">'.json_encode(['component' => 'destination-goteborg/pages/front', 'props' => ['still' => $still]]).'</script>';
}

it('stops before Chrome when the address does not serve the signed still page', function (int $status, string $answered) {
    // 200 without a still is what a server with another APP_KEY answers: the plain front page.
    Http::fake(['*' => Http::response(frontPageWith(null), $status, $status === 302 ? ['Location' => 'http://destination.test/site-password'] : [])]);

    // Not $this->artisan(), which matches one text to each line.
    $exitCode = Artisan::call('map:stills', ['--url' => 'http://destination.test', '--chrome' => '/nonexistent']);
    $output = preg_replace('/\s+/', ' ', Artisan::output());

    expect($exitCode)->toBe(1)
        ->and($output)->toContain(
            "http://destination.test/games/destination-goteborg answered {$answered}, not the signed still page.",
            'Nothing was written.',
            'Pass --url with the address of this app, which must have the same APP_KEY.',
        )
        ->not->toContain('signature')
        ->not->toContain('No Chrome');
    // One request: a redirect is not followed.
    Http::assertSentCount(1);
    Http::assertSent(fn ($request) => parse_url($request->url(), PHP_URL_PATH) === '/games/destination-goteborg' && str_contains($request->url(), 'signature='));
})->with([
    'another APP_KEY' => [200, '200'],
    'a hidden game' => [404, '404'],
    'the site password' => [302, '302 (a redirect)'],
]);

it('goes on to Chrome when the address serves the signed still page in every light', function () {
    Http::fake(function ($request) {
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);

        return Http::response(frontPageWith($query['still']));
    });

    $this->artisan('map:stills', ['--url' => 'http://destination.test', '--chrome' => '/nonexistent'])
        ->expectsOutputToContain('No Chrome at /nonexistent. Pass --chrome.')
        ->assertFailed();

    Http::assertSentCount(3);
});

it('asks for the dusk city straight down on a box around every route for the preview base', function () {
    Http::fake(['*' => Http::response(frontPageWith(null))]);

    $this->artisan('map:stills', ['--url' => 'http://destination.test', '--chrome' => '/nonexistent', '--preview' => true])->assertFailed();

    Http::assertSentCount(1);
    Http::assertSent(function ($request) {
        parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);
        [$west, $south, $east, $north] = array_map(floatval(...), explode(',', $query['top']));

        // Asperö in the south-west and Angered in the north-east lie inside it.
        return $query['still'] === 'dusk' && $west < 11.80 && $south < 57.62 && $east > 12.07 && $north > 57.79;
    });
});

/** A folder of its own with an old pair of stills in it. */
function stillFolder(): string
{
    $folder = sys_get_temp_dir().'/stills-'.bin2hex(random_bytes(4));
    mkdir($folder);
    file_put_contents("{$folder}/day-wide.avif", 'old avif');
    file_put_contents("{$folder}/day-wide.webp", 'old webp');

    return $folder;
}

it('publishes a new pair in place of the old one and leaves nothing beside it', function () {
    $folder = stillFolder();
    $publish = fn () => $this->publish("{$folder}/day-wide", ['avif' => 'new avif', 'webp' => 'new webp']);
    $publish->call(new RenderCityStills);

    expect(file_get_contents("{$folder}/day-wide.avif"))->toBe('new avif')
        ->and(file_get_contents("{$folder}/day-wide.webp"))->toBe('new webp')
        ->and(glob("{$folder}/*"))->toHaveCount(2);

    File::deleteDirectory($folder);
});

it('keeps the old pair and removes what it wrote when the new pair cannot go in', function () {
    $folder = stillFolder();
    // Something in the way of the old WebP, so it cannot be set aside after the AVIF was.
    mkdir("{$folder}/day-wide.webp.old");
    touch("{$folder}/day-wide.webp.old/in-the-way");
    $publish = fn () => $this->publish("{$folder}/day-wide", ['avif' => 'new avif', 'webp' => 'new webp']);

    expect(fn () => $publish->call(new RenderCityStills))->toThrow(ErrorException::class, 'rename');
    expect(file_get_contents("{$folder}/day-wide.avif"))->toBe('old avif')
        ->and(file_get_contents("{$folder}/day-wide.webp"))->toBe('old webp')
        ->and(glob("{$folder}/*.part"))->toBe([]);

    File::deleteDirectory($folder);
});
