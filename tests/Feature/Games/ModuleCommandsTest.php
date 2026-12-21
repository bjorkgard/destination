<?php

use App\Games\DestinationGoteborg\Console\RenderCityStills;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

it('registers map:stills from the module', function () {
    expect(Artisan::all()['map:stills'])->toBeInstanceOf(RenderCityStills::class);
});

it('gives every platform and module command its own name', function () {
    $names = collect([app_path('Console/Commands'), ...File::glob(app_path('Games/*/Console'), GLOB_ONLYDIR)])
        ->flatMap(fn (string $folder) => File::allFiles($folder))
        ->map(fn (SplFileInfo $file) => 'App\\'.str_replace(['/', '.php'], ['\\', ''], Str::after($file->getPathname(), app_path().'/')))
        ->filter(fn (string $class) => is_subclass_of($class, Command::class))
        ->map(fn (string $class) => app($class)->getName());

    expect($names->duplicates()->values()->all())->toBe([]);
});
