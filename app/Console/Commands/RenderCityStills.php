<?php

namespace App\Console\Commands;

use App\Enums\LightPhase;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\URL;
use RuntimeException;
use Throwable;

#[Signature('map:stills
    {--url= : The address the app answers on, by default APP_URL}
    {--chrome=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome : The Chrome or Chromium binary}')]
#[Description('Render the stills of the landing page from the real 3D city, in every light and both crops')]
class RenderCityStills extends Command
{
    /** Width, height and the most bytes each file may take: a wide crop for desktops and a tall one for phones. */
    private const array CROPS = [
        'wide' => [1600, 900, 300_000],
        'tall' => [800, 1422, 150_000],
    ];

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

        foreach (LightPhase::cases() as $phase) {
            if (! $this->servesStill($phase)) {
                $this->components->error("{$this->stillUrl($phase)} is not the signed still page. Does --url answer with this app and its APP_KEY?");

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
            foreach (LightPhase::cases() as $phase) {
                foreach (self::CROPS as $crop => [$width, $height, $budget]) {
                    $this->components->task("{$phase->value} {$crop}", fn () => $this->render($phase, $crop, $width, $height, $budget));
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
        $target = $this->send('Target.createTarget', ['url' => 'about:blank'])['targetId'];
        $session = $this->send('Target.attachToTarget', ['targetId' => $target, 'flatten' => true])['sessionId'];

        $this->send('Emulation.setDeviceMetricsOverride', ['width' => $width, 'height' => $height, 'deviceScaleFactor' => 1, 'mobile' => false], $session);
        // Herd's local editor adds a badge to every page.
        $this->send('Network.enable', [], $session);
        $this->send('Network.setBlockedURLs', ['urls' => ['*herd-studio*']], $session);
        $this->send('Page.navigate', ['url' => $this->stillUrl($phase)], $session);

        $deadline = time() + self::TIMEOUT;

        // Only the signed still page marks itself with data-still; the landing page runs a city too.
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

        $image = imagecreatefromstring($png) ?: throw new RuntimeException('Chrome sent no image.');
        $name = public_path("city/{$phase->value}-{$crop}");

        $this->publish($name, $this->encodeBoth($image, $budget));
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

    private function stillUrl(LightPhase $phase): string
    {
        return URL::signedRoute('home', ['still' => $phase->value]);
    }

    /** Whether the address serves the still page for a light: the signature holds there, so the page gets its still. */
    private function servesStill(LightPhase $phase): bool
    {
        $html = Http::timeout(30)->get($this->stillUrl($phase))->body();
        preg_match('/<script data-page="app" type="application\/json">(.*?)<\/script>/s', $html, $page);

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
