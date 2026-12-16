<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use PDO;
use ZipArchive;

#[Signature('map:terrain
    {--force : Build the tiles again when they already exist}')]
#[Description('Build the terrain tiles of Göteborg from Göteborgs Stad\'s 2022 elevation model')]
class BuildTerrainTiles extends Command
{
    private const string DOWNLOADS = 'https://opengeodata.goteborg.se/downloads/hojdmodell/2022/';

    /** Copernicus GLO-30, a 30 m surface model, fills in where the city's model has no data, like Mölndal and Partille. */
    private const array FILL_DOWNLOADS = [
        'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N57_00_E011_00_DEM/Copernicus_DSM_COG_10_N57_00_E011_00_DEM.tif',
        'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N57_00_E012_00_DEM/Copernicus_DSM_COG_10_N57_00_E012_00_DEM.tif',
    ];

    /** Pixels over which the city's heights fade into the fill at the edge of its data, so the edge has no cliff. */
    private const int BLEND_PIXELS = 30;

    private const string ATTRIBUTION = 'Höjdmodell 2022 © Göteborgs Stad (CC0); produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved';

    /** The 10 km blocks of the elevation model that the map's bounds reach, named by northing and easting in tens of kilometres. */
    private const array BLOCKS = ['638_13', '638_14', '638_15', '639_13', '639_14', '639_15', '640_13', '640_14', '640_15', '640_16', '641_14', '641_15', '641_16'];

    /** The map's bounds (11.70, 57.55 to 12.20, 57.85) in SWEREF 99 12 00 metres, widened to whole kilometres: west, south, east, north. */
    private const array BOUNDS = [132000, 6381000, 162000, 6415000];

    /** Web Mercator metres per pixel, about 5 m on the ground at Göteborg's latitude. */
    private const int RESOLUTION = 10;

    /** Tiles are 512 pixels, so zoom 13 has about 5 m pixels on the ground. */
    private const int MIN_ZOOM = 8;

    private const int MAX_ZOOM = 13;

    /** Known heights in metres to check the tiles against, each within its tolerance. */
    private const array SPOT_HEIGHTS = [
        'Ramberget' => ['lon' => 11.936202, 'lat' => 57.714583, 'metres' => 87, 'tolerance' => 5],
        'Masthuggskyrkan' => ['lon' => 11.9374637, 'lat' => 57.6971231, 'metres' => 55, 'tolerance' => 5],
        'Göta älv' => ['lon' => 11.9540, 'lat' => 57.7083, 'metres' => 0, 'tolerance' => 2],
        // GLO-30 puts the station on the Mölndalsån valley floor at about 4 m; where both models have data and the city reads 1-15 m, GLO-30 is a median 0.5 m higher.
        'Mölndal station, from the fill' => ['lon' => 12.01707, 'lat' => 57.65632, 'metres' => 5, 'tolerance' => 5],
        'The sea off Vinga, from the fill' => ['lon' => 11.7200, 'lat' => 57.6400, 'metres' => 0, 'tolerance' => 2],
    ];

    /** rio rgbify, except that rio-rgbify 0.4.0 asks rasterio for bounds with densify_pts=0, which rasterio 1.3 and later refuse. */
    private const string RGBIFY = 'import sys, rasterio.warp, rio_rgbify.mbtiler as mbtiler'
        .'; mbtiler.transform_bounds = lambda *args, **options: rasterio.warp.transform_bounds(*args, **(options | {"densify_pts": 21}))'
        .'; from rio_rgbify.scripts.cli import rgbify'
        .'; rgbify.main(args=sys.argv[1:])';

    /**
     * Fill the city's model where it has no data, fading its heights into the fill over the last pixels
     * before the edge. Arguments: the city raster, the output, the fade in pixels, then the fill rasters.
     */
    private const string BLEND = <<<'PYTHON'
        import sys
        import numpy as np
        import rasterio
        from rasterio.warp import Resampling, reproject

        city_path, out_path, fade, *fill_paths = sys.argv[1:]
        with rasterio.open(city_path) as city:
            profile = city.profile
            heights = city.read(1)
            has_city = heights != city.nodata
            fill = np.full(heights.shape, np.nan, dtype=np.float32)
            for path in fill_paths:
                with rasterio.open(path) as source:
                    reproject(rasterio.band(source, 1), fill, dst_transform=city.transform, dst_crs=city.crs,
                              dst_nodata=np.nan, init_dest_nodata=False, resampling=Resampling.bilinear)

        # Pixels from the edge of the city's data, counted by eroding it; the raster's own border is no edge.
        weight = np.zeros(heights.shape, dtype=np.float32)
        inside = has_city.copy()
        for _ in range(int(fade)):
            weight += inside
            padded = np.pad(inside, 1, constant_values=True)
            inside = inside & padded[:-2, 1:-1] & padded[2:, 1:-1] & padded[1:-1, :-2] & padded[1:-1, 2:]
        weight /= int(fade)

        missing = np.isnan(fill) & ~has_city
        if missing.any():
            sys.exit(f"{int(missing.sum())} pixels have neither city nor fill heights")
        blended = np.where(has_city, weight * heights + (1 - weight) * np.nan_to_num(fill), fill)

        profile.update(nodata=None)
        with rasterio.open(out_path, "w", **profile) as out:
            out.write(blended.astype(np.float32), 1)
        print(f"{(~has_city).mean():.0%} of the pixels come from the fill")
        PYTHON;

    private const array PYTHON_PACKAGES = ['rio-rgbify==0.4.0', 'rasterio==1.5.2'];

    public function handle(): int
    {
        $build = storage_path('app/map-build');
        $target = "{$build}/out/terrain.pmtiles";

        if (Process::run(['which', 'pmtiles'])->failed()) {
            $this->components->error('The pmtiles command is missing. Install the single binary from https://github.com/protomaps/go-pmtiles/releases onto your PATH.');

            return self::FAILURE;
        }

        if (File::exists($target) && ! $this->option('force')) {
            if (Process::run(['pmtiles', 'verify', $target])->successful()) {
                $this->components->info("{$target} already exists (".$this->megabytes($target).'). Pass --force to build it again.');

                return $this->checkSpotHeights($target) ? self::SUCCESS : self::FAILURE;
            }

            $this->components->warn("{$target} is damaged, so it is built again.");
        }

        $rio = "{$build}/venv/bin/rio";

        if (! File::exists($rio)) {
            if (Process::run(['which', 'python3.12'])->failed()) {
                $this->components->error('Python 3.12 is missing, which rasterio needs. Install it with: brew install python@3.12');

                return self::FAILURE;
            }

            $this->components->task('Install rio-rgbify into '.dirname($rio, 2), function () use ($build) {
                Process::forever()->run(['python3.12', '-m', 'venv', "{$build}/venv"])->throw();
                Process::forever()->run(["{$build}/venv/bin/pip", 'install', '--quiet', ...self::PYTHON_PACKAGES])->throw();
            });
        }

        File::ensureDirectoryExists("{$build}/raw");
        File::ensureDirectoryExists("{$build}/out");

        foreach (self::BLOCKS as $block) {
            $this->download(self::DOWNLOADS."hojdmodell_2022_{$block}.zip", "{$build}/raw");
        }

        $fills = array_map(fn (string $url) => $this->download($url, "{$build}/raw"), self::FILL_DOWNLOADS);

        $mosaic = "{$build}/raw/hojdmodell_2022.vrt";
        $mercator = "{$build}/raw/hojdmodell_2022_3857.tif";
        $filled = "{$build}/raw/terrain_3857.tif";
        $mbtiles = "{$build}/raw/terrain.mbtiles";

        $this->components->task('Join the 1 km tiles into '.basename($mosaic), fn () => File::put($mosaic, $this->mosaic("{$build}/raw")));

        $this->components->task('Reproject to Web Mercator at '.self::RESOLUTION.' m pixels', fn () => Process::forever()->run([
            $rio, 'warp', $mosaic, $mercator,
            '--dst-crs', 'EPSG:3857', '--res', (string) self::RESOLUTION, '--resampling', 'average',
            '--dst-nodata', '-9999', '--threads', '8', '--co', 'COMPRESS=DEFLATE', '--co', 'TILED=YES', '--co', 'BIGTIFF=IF_SAFER', '--overwrite',
        ])->throw());

        $this->components->task('Fill the places outside the city with GLO-30, faded over '.self::BLEND_PIXELS.' pixels', fn () => Process::forever()->run([
            "{$build}/venv/bin/python", '-c', self::BLEND, $mercator, $filled, (string) self::BLEND_PIXELS, ...$fills,
        ])->throw());

        // Terrarium is height + 32768 in steps of 1/256 m, which rio-rgbify writes as base -32768 and interval 1/256.
        $this->components->task('Encode terrarium tiles for zoom '.self::MIN_ZOOM.' to '.self::MAX_ZOOM, fn () => Process::forever()->run([
            "{$build}/venv/bin/python", '-c', self::RGBIFY, $filled, $mbtiles,
            '--base-val', '-32768', '--interval', '0.00390625',
            '--min-z', (string) self::MIN_ZOOM, '--max-z', (string) self::MAX_ZOOM, '--format', 'png', '--workers', '8',
        ])->throw());

        $this->components->task('Name the tiles and set their bounds and attribution', fn () => $this->describe($mbtiles));

        $this->components->task('Write '.basename($target), function () use ($mbtiles, $target) {
            Process::forever()->run(['pmtiles', 'convert', '--force', $mbtiles, "{$target}.part"])->throw();
            File::move("{$target}.part", $target);
        });

        $this->components->info("Wrote {$target} (".$this->megabytes($target).').');

        return $this->checkSpotHeights($target) ? self::SUCCESS : self::FAILURE;
    }

    /**
     * Download a file unless an earlier run already did, and give its path.
     */
    private function download(string $url, string $folder): string
    {
        $file = basename($url);
        $path = "{$folder}/{$file}";

        if (File::exists($path)) {
            $this->components->twoColumnDetail($file, 'already downloaded, '.$this->megabytes($path));

            return $path;
        }

        $this->components->task("Download {$file}", function () use ($url, $path) {
            Http::timeout(3600)->sink("{$path}.part")->get($url)->throw();
            File::move("{$path}.part", $path);
        });

        $this->components->twoColumnDetail($url, $this->megabytes($path));

        return $path;
    }

    /**
     * Write the metadata that pmtiles convert copies into the archive's header.
     */
    private function describe(string $mbtiles): void
    {
        $metadata = [
            'name' => 'Göteborg terrain',
            'description' => 'Terrarium-encoded heights, 512 px tiles',
            'attribution' => self::ATTRIBUTION,
            'bounds' => '11.70,57.55,12.20,57.85',
            'center' => '11.95,57.70,12',
            'minzoom' => (string) self::MIN_ZOOM,
            'maxzoom' => (string) self::MAX_ZOOM,
        ];

        $database = new PDO("sqlite:{$mbtiles}");
        $database->beginTransaction();
        $delete = $database->prepare('delete from metadata where name = ?');
        $insert = $database->prepare('insert into metadata (name, value) values (?, ?)');

        foreach ($metadata as $name => $value) {
            $delete->execute([$name]);
            $insert->execute([$name, $value]);
        }

        $database->commit();
    }

    /**
     * Build a GDAL virtual raster of every 1 km tile inside the bounds, read straight from the zip files.
     *
     * Each tile is named by its south-west corner in kilometres, like 6398_147.tif. Pixels without a height
     * and places outside the city have no tile, and stay without data (-9999) for the fill.
     */
    private function mosaic(string $folder): string
    {
        [$west, $south, $east, $north] = self::BOUNDS;
        $sources = [];

        foreach (self::BLOCKS as $block) {
            $zipPath = "{$folder}/hojdmodell_2022_{$block}.zip";
            $zip = new ZipArchive;
            $zip->open($zipPath);

            for ($index = 0; $index < $zip->numFiles; $index++) {
                $entry = (string) $zip->getNameIndex($index);

                if (! preg_match('/(\d{4})_(\d{3})\.tif$/', $entry, $match)) {
                    continue;
                }

                $tileSouth = (int) $match[1] * 1000;
                $tileWest = (int) $match[2] * 1000;

                if ($tileWest >= $east || $tileWest + 1000 <= $west || $tileSouth >= $north || $tileSouth + 1000 <= $south) {
                    continue;
                }

                $xOffset = ($tileWest - $west) * 2;
                $yOffset = ($north - $tileSouth - 1000) * 2;
                $sources[] = "<ComplexSource><SourceFilename relativeToVRT=\"0\">/vsizip/{$zipPath}/{$entry}</SourceFilename><SourceBand>1</SourceBand>"
                    ."<SrcRect xOff=\"0\" yOff=\"0\" xSize=\"2000\" ySize=\"2000\"/><DstRect xOff=\"{$xOffset}\" yOff=\"{$yOffset}\" xSize=\"2000\" ySize=\"2000\"/><NODATA>-9999</NODATA></ComplexSource>";
            }

            $zip->close();
        }

        $width = ($east - $west) * 2;
        $height = ($north - $south) * 2;

        return "<VRTDataset rasterXSize=\"{$width}\" rasterYSize=\"{$height}\">\n<SRS>EPSG:3007</SRS>\n"
            ."<GeoTransform>{$west}, 0.5, 0, {$north}, 0, -0.5</GeoTransform>\n"
            ."<VRTRasterBand dataType=\"Float32\" band=\"1\">\n<NoDataValue>-9999</NoDataValue>\n".implode("\n", $sources)."\n</VRTRasterBand>\n</VRTDataset>\n";
    }

    /**
     * Read the known heights back out of the finished tiles, and tell whether each is within its tolerance.
     */
    private function checkSpotHeights(string $archive): bool
    {
        $tiles = 2 ** self::MAX_ZOOM;
        $allWithin = true;

        foreach (self::SPOT_HEIGHTS as $place => $spot) {
            $x = ($spot['lon'] + 180) / 360 * $tiles;
            $y = (1 - log(tan(deg2rad($spot['lat'])) + 1 / cos(deg2rad($spot['lat']))) / M_PI) / 2 * $tiles;
            $tile = Process::run(['pmtiles', 'tile', $archive, (string) self::MAX_ZOOM, (string) (int) $x, (string) (int) $y])->throw()->output();
            $image = imagecreatefromstring($tile);

            if ($image === false) {
                $this->components->error("The tile at {$place} is not an image.");
                $allWithin = false;

                continue;
            }

            $rgb = imagecolorat($image, (int) (fmod($x, 1) * imagesx($image)), (int) (fmod($y, 1) * imagesy($image)));
            $metres = ($rgb >> 16 & 255) * 256 + ($rgb >> 8 & 255) + ($rgb & 255) / 256 - 32768;

            $within = abs($metres - $spot['metres']) <= $spot['tolerance'];
            $allWithin = $allWithin && $within;

            $this->components->twoColumnDetail("{$place}, expected {$spot['metres']} ± {$spot['tolerance']} m", sprintf('%.1f m %s', $metres, $within ? 'OK' : 'OUTSIDE'));
        }

        if (! $allWithin) {
            $this->components->error('A height is outside its tolerance.');
        }

        return $allWithin;
    }

    private function megabytes(string $path): string
    {
        return sprintf('%.1f MB', File::size($path) / 1_000_000);
    }
}
