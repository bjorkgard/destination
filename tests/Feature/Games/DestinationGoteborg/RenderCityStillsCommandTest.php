<?php

use App\Games\DestinationGoteborg\Console\RenderCityStills;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;

it('stops before Chrome when the address does not serve the signed still page', function () {
    // What a server with another APP_KEY answers: the plain landing page, with no still.
    Http::fake(['*' => Http::response('<script data-page="app" type="application/json">{"component":"welcome","props":{"still":null}}</script>')]);

    $this->artisan('map:stills', ['--url' => 'http://destination.test', '--chrome' => '/nonexistent'])
        ->expectsOutputToContain('not the signed still page')
        ->assertFailed();

    Http::assertSent(fn ($request) => str_contains($request->url(), 'signature='));
});

it('asks for the dusk city straight down on a box around every route for the preview base', function () {
    Http::fake(['*' => Http::response('<script data-page="app" type="application/json">{"component":"welcome","props":{"still":null}}</script>')]);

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
