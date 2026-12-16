<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;

#[Signature('map:vector
    {--build= : The Protomaps daily build to extract from, like 20261216, by default the newest}
    {--force : Extract again when the tiles already exist}')]
#[Description('Extract the vector tiles of Göteborg from a Protomaps daily build')]
class BuildVectorTiles extends Command
{
    private const string BUILDS = 'https://build.protomaps.com/';

    private const string BUILD_LIST = 'https://build-metadata.protomaps.dev/builds.json';

    /** West, south, east, north. */
    private const string BOUNDS = '11.70,57.55,12.20,57.85';

    private const int MAX_ZOOM = 15;

    public function handle(): int
    {
        $target = storage_path('app/map-build/out/goteborg.pmtiles');

        if (Process::run(['which', 'pmtiles'])->failed()) {
            $this->components->error('The pmtiles command is missing. Install the single binary from https://github.com/protomaps/go-pmtiles/releases onto your PATH.');

            return self::FAILURE;
        }

        if (File::exists($target) && ! $this->option('force')) {
            if (Process::run(['pmtiles', 'verify', $target])->successful()) {
                $this->components->info("{$target} already exists (".$this->megabytes($target).'). Pass --force to extract it again.');

                return self::SUCCESS;
            }

            $this->components->warn("{$target} is damaged, so it is extracted again.");
        }

        $build = $this->option('build') ?? basename((string) Http::get(self::BUILD_LIST)->throw()->collect()->last()['key'], '.pmtiles');
        $source = self::BUILDS."{$build}.pmtiles";

        File::ensureDirectoryExists(dirname($target));

        // Extract next to the target and move it into place only when complete, so a stopped run leaves no half file behind.
        $this->components->task("Extract {$source}, bounds ".self::BOUNDS.', up to zoom '.self::MAX_ZOOM, function () use ($source, $target) {
            File::delete("{$target}.part");
            Process::forever()->run(['pmtiles', 'extract', $source, "{$target}.part", '--bbox='.self::BOUNDS, '--maxzoom='.self::MAX_ZOOM])->throw();
            File::move("{$target}.part", $target);
        });

        $this->components->info("Wrote {$target} (".$this->megabytes($target).').');

        return self::SUCCESS;
    }

    private function megabytes(string $path): string
    {
        return sprintf('%.1f MB', File::size($path) / 1_000_000);
    }
}
