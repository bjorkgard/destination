<?php

namespace App\Games\DestinationGoteborg\Console;

use App\Enums\LightPhase;
use App\Games\DestinationGoteborg\Actions\DrawFlightPreview;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

#[Signature('map:stills
    {--url= : The address the app answers on, by default APP_URL}
    {--chrome=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome : The Chrome or Chromium binary}
    {--preview : Render only the city at dusk seen straight down, which the flight previews are drawn on}')]
#[Description('Render the stills of Destination Göteborg\'s front page from the real 3D city, in every light and both crops, or the base of the flight previews')]
class RenderCityStills extends Command
{
    /** Width, height and the most bytes each file may take: a wide crop for desktops and a tall one for phones. */
    private const array CROPS = [
        'wide' => [1600, 900, 300_000],
        'tall' => [800, 1422, 150_000],
    ];

    /** The most bytes the base of the flight previews may take. */
    private const int PREVIEW_BUDGET = 300_000;

    /** The share of the routes' height and width added on each side of the preview's box. */
    private const float PREVIEW_MARGIN = 0.06;

    /** A column is a seam when this share of its rows is darker than the columns SEAM_REACH away on both sides. */
    private const float SEAM_ROWS = 0.5;

    private const int SEAM_REACH = 4;

    /** Luminance (0-255) by which a seam's pixel is darker than both. */
    private const int SEAM_DEPTH = 4;

    /** Seconds to wait for the city to be drawn. */
    private const int TIMEOUT = 120;

    /** Seconds to wait for Chrome to answer one DevTools command. */
    private const int ANSWER_TIMEOUT = 30;

    /** @var resource */
    private $commands;

    /** @var resource */
    private $answers;

    private int $lastId = 0;

    private string $buffer = '';

    public function handle(): int
    {
        // The page checks the signature against the address it is visited on.
        URL::forceRootUrl(rtrim($this->option('url') ?? config('app.url'), '/'));
        $box = $this->option('preview') ? $this->previewBox() : null;

        foreach ($box === null ? LightPhase::cases() : [LightPhase::Dusk] as $phase) {
            $answer = $this->askForStill($phase, $box);

            if (! $this->isStill($answer, $phase)) {
                // Without the query: the signature opens the bare scene to anyone who reads the message.
                $address = Str::before($this->stillUrl($phase, $box), '?');
                $status = $answer->status().($answer->redirect() ? ' (a redirect)' : '');
                $this->components->error("{$address} answered {$status}, not the signed still page. Nothing was written. Pass --url with the address of this app, which must have the same APP_KEY.");

                return self::FAILURE;
            }
        }

        if (! is_executable($this->option('chrome'))) {
            $this->components->error("No Chrome at {$this->option('chrome')}. Pass --chrome.");

            return self::FAILURE;
        }

        $profile = storage_path('app/map-build/chrome-profile');
        File::deleteDirectory($profile);
        File::ensureDirectoryExists(public_path('city'));

        // Chrome reads DevTools commands from fd 3 and answers on fd 4, so no WebSocket client is needed.
        $chrome = proc_open([
            $this->option('chrome'), '--headless=new', '--remote-debugging-pipe', "--user-data-dir={$profile}",
            '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--no-first-run', 'about:blank',
        ], [0 => ['pipe', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w'], 3 => ['pipe', 'r'], 4 => ['pipe', 'w']], $pipes);

        if (! is_resource($chrome)) {
            throw new RuntimeException('Chrome did not start.');
        }

        [$this->commands, $this->answers] = [$pipes[3], $pipes[4]];

        try {
            if ($box !== null) {
                $this->components->task('dusk straight down', fn () => $this->renderPreviewBase($box));
            } else {
                foreach (LightPhase::cases() as $phase) {
                    foreach (self::CROPS as $crop => [$width, $height, $budget]) {
                        $this->components->task("{$phase->value} {$crop}", fn () => $this->render($phase, $crop, $width, $height, $budget));
                    }
                }
            }
        } finally {
            fclose($this->commands);
            fclose($this->answers);
            proc_terminate($chrome);
            proc_close($chrome);
            File::deleteDirectory($profile);
        }

        return self::SUCCESS;
    }

    private function render(LightPhase $phase, string $crop, int $width, int $height, int $budget): void
    {
        $this->publish(public_path("city/{$phase->value}-{$crop}"), $this->encodeBoth($this->capture($phase, $width, $height), $budget));
    }

    /**
     * The city at dusk straight down on the box, as WebP, and the box beside it as JSON: the previews project the routes
     * with it, so the two are put in place together.
     *
     * @param  array{west: float, south: float, east: float, north: float}  $box
     */
    private function renderPreviewBase(array $box): void
    {
        $image = $this->capture(LightPhase::Dusk, DrawFlightPreview::WIDTH, DrawFlightPreview::HEIGHT, $box);
        $this->mendSeams($image);

        $this->publish(resource_path(DrawFlightPreview::BASE), [
            'webp' => $this->fit(self::PREVIEW_BUDGET, fn (int $quality) => $this->encode(fn () => imagewebp($image, null, $quality))),
            'json' => json_encode($box, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR)."\n",
        ]);
    }

    /**
     * Paints each dark column that runs through the whole image from the columns beside it. The tile sets end at
     * 12.2° east, inside the preview's box, and their edge draws such a line; a road is dark in too few rows to count.
     */
    private function mendSeams(\GdImage $image): void
    {
        [$width, $height] = [imagesx($image), imagesy($image)];
        $luminance = function (int $x, int $y) use ($image): float {
            $rgb = imagecolorat($image, $x, $y);

            return 0.299 * (($rgb >> 16) & 0xFF) + 0.587 * (($rgb >> 8) & 0xFF) + 0.114 * ($rgb & 0xFF);
        };
        $isSeam = [];

        for ($x = self::SEAM_REACH; $x < $width - self::SEAM_REACH; $x++) {
            $darkRows = 0;

            for ($y = 0; $y < $height; $y++) {
                $sides = min($luminance($x - self::SEAM_REACH, $y), $luminance($x + self::SEAM_REACH, $y));
                $darkRows += $luminance($x, $y) < $sides - self::SEAM_DEPTH ? 1 : 0;
            }

            $isSeam[$x] = $darkRows >= $height * self::SEAM_ROWS;
        }

        for ($x = self::SEAM_REACH; $x < $width - self::SEAM_REACH; $x++) {
            if (! $isSeam[$x]) {
                continue;
            }

            [$left, $right] = [$x - 1, $x];

            while ($isSeam[$right] ?? false) {
                $right++;
            }

            for ($y = 0; $y < $height; $y++) {
                [$from, $to] = [imagecolorat($image, $left, $y), imagecolorat($image, $right, $y)];

                for ($column = $x; $column < $right; $column++) {
                    $share = ($column - $left) / ($right - $left);
                    $channel = fn (int $shift) => (int) round((($from >> $shift) & 0xFF) * (1 - $share) + (($to >> $shift) & 0xFF) * $share);
                    imagesetpixel($image, $column, $y, ($channel(16) << 16) | ($channel(8) << 8) | $channel(0));
                }
            }

            $x = $right;
        }
    }

    /**
     * West, south, east and north of every route in the geometry with a margin, widened in Web Mercator to the shape
     * of the preview.
     *
     * @return array{west: float, south: float, east: float, north: float}
     */
    private function previewBox(): array
    {
        $geometry = json_decode(File::get(resource_path('maps/goteborg-geometry.json')), true, flags: JSON_THROW_ON_ERROR);
        $points = array_merge(...array_column($geometry['routes'], 'coordinates'));

        if ($points === []) {
            throw new RuntimeException('The geometry has no routes to frame.');
        }

        $xs = array_map(fn (array $point) => ($point[0] + 180) / 360, $points);
        $ys = array_map(fn (array $point) => (1 - log(tan(M_PI / 4 + deg2rad($point[1]) / 2)) / M_PI) / 2, $points);
        [$width, $height] = [max($xs) - min($xs), max($ys) - min($ys)];
        [$width, $height] = [$width * (1 + 2 * self::PREVIEW_MARGIN), $height * (1 + 2 * self::PREVIEW_MARGIN)];
        $aspect = DrawFlightPreview::WIDTH / DrawFlightPreview::HEIGHT;
        [$width, $height] = [max($width, $height * $aspect), max($height, $width / $aspect)];
        [$middleX, $middleY] = [(max($xs) + min($xs)) / 2, (max($ys) + min($ys)) / 2];
        $lat = fn (float $y) => rad2deg(atan(sinh(M_PI * (1 - 2 * $y))));

        return [
            'west' => ($middleX - $width / 2) * 360 - 180,
            'south' => $lat($middleY + $height / 2),
            'east' => ($middleX + $width / 2) * 360 - 180,
            'north' => $lat($middleY - $height / 2),
        ];
    }

    /**
     * The still page drawn by Chrome at a size, straight down on the box when one is given.
     *
     * @param  array{west: float, south: float, east: float, north: float}|null  $box
     */
    private function capture(LightPhase $phase, int $width, int $height, ?array $box = null): \GdImage
    {
        $target = $this->send('Target.createTarget', ['url' => 'about:blank'])['targetId'];
        $session = $this->send('Target.attachToTarget', ['targetId' => $target, 'flatten' => true])['sessionId'];

        $this->send('Emulation.setDeviceMetricsOverride', ['width' => $width, 'height' => $height, 'deviceScaleFactor' => 1, 'mobile' => false], $session);
        // Herd's local editor adds a badge to every page.
        $this->send('Network.enable', [], $session);
        $this->send('Network.setBlockedURLs', ['urls' => ['*herd-studio*']], $session);
        $this->send('Page.navigate', ['url' => $this->stillUrl($phase, $box)], $session);

        $deadline = time() + self::TIMEOUT;

        // Only the signed still page marks itself with data-still; the front page runs a city without it.
        while (($drawn = $this->evaluate('document.querySelector(\'[data-city="running"]\')?.dataset.still ?? (document.querySelector(\'[data-city="running"]\') ? "" : null)', $session)) === null) {
            if (time() > $deadline) {
                throw new RuntimeException("The {$phase->value} city was not drawn within ".self::TIMEOUT.' s.');
            }

            usleep(250_000);
        }

        if ($drawn !== $phase->value) {
            throw new RuntimeException("Chrome drew a city that is not the signed {$phase->value} still.");
        }

        $png = base64_decode($this->send('Page.captureScreenshot', ['format' => 'png'], $session)['data']);
        $this->send('Target.closeTarget', ['targetId' => $target]);

        return imagecreatefromstring($png) ?: throw new RuntimeException('Chrome sent no image.');
    }

    /**
     * Puts a new pair of stills in place of the old one as one step: both are written aside, the old pair is set aside
     * until both new files are in, and any failure puts the old pair back. Nothing written aside is left behind.
     *
     * @param  array<string, string>  $files  The bytes of each file, by extension.
     */
    private function publish(string $name, array $files): void
    {
        $placed = [];

        try {
            foreach ($files as $format => $bytes) {
                if (File::put("{$name}.{$format}.part", $bytes) !== strlen($bytes)) {
                    throw new RuntimeException("Could not write {$name}.{$format}.part.");
                }
            }

            foreach (array_keys($files) as $format) {
                if (File::exists("{$name}.{$format}") && ! File::move("{$name}.{$format}", "{$name}.{$format}.old")) {
                    throw new RuntimeException("Could not set {$name}.{$format} aside.");
                }
            }

            foreach (array_keys($files) as $format) {
                if (! File::move("{$name}.{$format}.part", "{$name}.{$format}")) {
                    throw new RuntimeException("Could not move {$name}.{$format} into place.");
                }

                $placed[] = $format;
            }
        } catch (Throwable $failure) {
            foreach (array_keys($files) as $format) {
                if (File::isFile("{$name}.{$format}.old")) {
                    File::move("{$name}.{$format}.old", "{$name}.{$format}");
                } elseif (in_array($format, $placed, true)) {
                    File::delete("{$name}.{$format}");
                }
            }

            throw $failure;
        } finally {
            foreach (array_keys($files) as $format) {
                File::delete(["{$name}.{$format}.part", ...(File::isFile("{$name}.{$format}.old") ? ["{$name}.{$format}.old"] : [])]);
            }
        }
    }

    /**
     * The WebP within the budget, then an AVIF smaller than it, so the AVIF the page preloads is never the larger one.
     *
     * @return array{avif: string, webp: string}
     */
    private function encodeBoth(\GdImage $image, int $budget): array
    {
        $webp = $this->fit($budget, fn (int $quality) => $this->encode(fn () => imagewebp($image, null, $quality)));

        return [
            'avif' => $this->fit(strlen($webp) - 1, fn (int $quality) => $this->encode(fn () => imageavif($image, null, $quality, 4))),
            'webp' => $webp,
        ];
    }

    /**
     * @param  array{west: float, south: float, east: float, north: float}|null  $box
     */
    private function stillUrl(LightPhase $phase, ?array $box = null): string
    {
        return URL::signedRoute('destination-goteborg.show', ['still' => $phase->value, ...($box === null ? [] : ['top' => implode(',', $box)])]);
    }

    /**
     * What the address answers itself: a redirect, such as to the site password, is not followed.
     *
     * @param  array{west: float, south: float, east: float, north: float}|null  $box
     */
    private function askForStill(LightPhase $phase, ?array $box = null): Response
    {
        return Http::timeout(30)->withoutRedirecting()->get($this->stillUrl($phase, $box));
    }

    /**
     * Whether the answer is the still page for a light: the signature holds there, so the page gets its still.
     */
    private function isStill(Response $answer, LightPhase $phase): bool
    {
        preg_match('/<script data-page="app" type="application\/json">(.*?)<\/script>/s', $answer->body(), $page);

        return (json_decode($page[1] ?? 'null', true)['props']['still'] ?? null) === $phase->value;
    }

    /**
     * The best quality that stays within the budget, coarser steps first.
     *
     * @param  callable(int): string  $encode
     */
    private function fit(int $budget, callable $encode): string
    {
        foreach (range(80, 20, 5) as $quality) {
            $bytes = $encode($quality);

            if (strlen($bytes) <= $budget) {
                return $bytes;
            }
        }

        throw new RuntimeException("No quality fits {$budget} bytes.");
    }

    /**
     * @param  callable(): bool  $write
     */
    private function encode(callable $write): string
    {
        ob_start();
        $written = $write();
        $bytes = ob_get_clean();

        if (! $written || ! is_string($bytes) || $bytes === '') {
            throw new RuntimeException('GD could not encode the still.');
        }

        return $bytes;
    }

    private function evaluate(string $expression, string $session): mixed
    {
        return $this->send('Runtime.evaluate', ['expression' => $expression, 'returnByValue' => true], $session)['result']['value'] ?? null;
    }

    /**
     * Sends one DevTools command and waits for its answer, passing over events.
     *
     * @param  array<string, mixed>  $params
     * @return array<string, mixed>
     */
    private function send(string $method, array $params = [], ?string $session = null): array
    {
        $id = ++$this->lastId;
        $command = json_encode(array_filter(['id' => $id, 'method' => $method, 'params' => (object) $params, 'sessionId' => $session]), JSON_THROW_ON_ERROR)."\0";

        if (fwrite($this->commands, $command) !== strlen($command)) {
            throw new RuntimeException("Could not send {$method} to Chrome.");
        }

        $deadline = microtime(true) + self::ANSWER_TIMEOUT;

        while (true) {
            while (($end = strpos($this->buffer, "\0")) === false) {
                [$read, $write, $except] = [[$this->answers], null, null];
                $left = $deadline - microtime(true);

                if ($left <= 0 || ! stream_select($read, $write, $except, (int) $left, (int) (fmod($left, 1) * 1_000_000))) {
                    throw new RuntimeException("Chrome did not answer {$method} within ".self::ANSWER_TIMEOUT.' s.');
                }

                $chunk = fread($this->answers, 1 << 16);

                if ($chunk === false || ($chunk === '' && feof($this->answers))) {
                    throw new RuntimeException('Chrome closed the DevTools pipe.');
                }

                $this->buffer .= $chunk;
            }

            $message = json_decode(substr($this->buffer, 0, $end), true, flags: JSON_THROW_ON_ERROR);
            $this->buffer = substr($this->buffer, $end + 1);

            if (($message['id'] ?? null) === $id) {
                return isset($message['error'])
                    ? throw new RuntimeException("{$method}: {$message['error']['message']}")
                    : $message['result'];
            }
        }
    }
}
