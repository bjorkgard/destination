<?php

use Illuminate\Support\Facades\File;

beforeEach(function () {
    $this->directory = sys_get_temp_dir().'/fill-blank-keys-'.bin2hex(random_bytes(8));
    File::makeDirectory($this->directory);
    $this->app->useEnvironmentPath($this->directory);
    $this->app->detectEnvironment(fn () => 'local');
    // phpunit.xml sets both keys, which would count as supplied by the environment.
    config(['app.key' => null, 'players.handle_hash_key' => null]);
});

afterEach(fn () => File::deleteDirectory($this->directory));

function writeEnv(string $contents): void
{
    File::put(app()->environmentFilePath(), $contents);
}

function envFile(): string
{
    return File::get(app()->environmentFilePath());
}

it('fills the blank keys', function () {
    writeEnv("APP_ENV=local\r\nAPP_KEY=\r\nHANDLE_HASH_KEY=\nAPP_DEBUG=true\n");
    chmod(app()->environmentFilePath(), 0640);

    $this->artisan('app:fill-blank-keys')->assertSuccessful();

    expect(envFile())->toMatch('#\AAPP_ENV=local\r\nAPP_KEY=base64:[A-Za-z0-9+/]{43}=\r\nHANDLE_HASH_KEY=[0-9a-f]{64}\nAPP_DEBUG=true\n\z#');
    clearstatcache();
    expect(fileperms(app()->environmentFilePath()) & 0777)->toBe(0640);
});

it('keeps the keys that have a value', function () {
    $contents = "APP_KEY=base64:kept\nHANDLE_HASH_KEY=kept\n";
    writeEnv($contents);

    $this->artisan('app:fill-blank-keys')->assertSuccessful();

    expect(envFile())->toBe($contents);
});

it('leaves lines whose name only ends like a key', function () {
    writeEnv("REVERB_APP_KEY=\nVITE_REVERB_APP_KEY=\nAPP_KEY=\nHANDLE_HASH_KEY=kept\n");

    $this->artisan('app:fill-blank-keys')->assertSuccessful();

    expect(envFile())->toStartWith("REVERB_APP_KEY=\nVITE_REVERB_APP_KEY=\nAPP_KEY=base64:");
});

it('leaves the handle key blank outside local and says why', function () {
    $this->app->detectEnvironment(fn () => 'production');
    writeEnv("APP_KEY=\nHANDLE_HASH_KEY=\n");

    $this->artisan('app:fill-blank-keys')
        ->expectsOutputToContain('restore the old key')
        ->assertSuccessful();

    expect(envFile())->toMatch('#\AAPP_KEY=base64:\S+\nHANDLE_HASH_KEY=\n\z#');
});

dataset('unset key lines', [
    'no line' => [''],
    'empty quotes' => ["{name}=\"\"\n"],
    'spaces around the sign' => ["{name} = \n"],
    'a comment' => ["{name}= # note\n"],
    'export' => ["export {name}=\n"],
]);

it('names a key that is still unset and fails', function (string $name, string $other, string $line) {
    writeEnv("{$other}=\n".str_replace('{name}', $name, $line));

    $this->artisan('app:fill-blank-keys')
        ->expectsOutputToContain("Put a line {$name}= alone in .env and run composer setup again.")
        ->assertExitCode(1);

    expect(envFile())->toMatch("#^{$other}=\\S+$#m");
})->with([
    ['APP_KEY', 'HANDLE_HASH_KEY'],
    ['HANDLE_HASH_KEY', 'APP_KEY'],
])->with('unset key lines');

it('only warns about an unset handle key outside local', function (string $line) {
    $this->app->detectEnvironment(fn () => 'production');
    writeEnv("APP_KEY=base64:kept\n".str_replace('{name}', 'HANDLE_HASH_KEY', $line));

    $this->artisan('app:fill-blank-keys')
        ->expectsOutputToContain('restore the old key')
        ->assertSuccessful();
})->with('unset key lines');

it('accepts keys that the environment supplies', function () {
    config(['app.key' => 'base64:supplied', 'players.handle_hash_key' => 'supplied']);
    writeEnv("APP_ENV=local\n");

    $this->artisan('app:fill-blank-keys')->assertSuccessful();

    expect(envFile())->toBe("APP_ENV=local\n");
});
