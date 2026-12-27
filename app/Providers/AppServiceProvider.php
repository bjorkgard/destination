<?php

namespace App\Providers;

use App\Enums\Role;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Http\Middleware\IdentifyGuest;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Foundation\DevCommands;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Symfony\Component\HttpFoundation\Response;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(GameMap::class, fn () => GameMap::fromFile(resource_path('maps/goteborg.json')));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureGates();
        $this->configureRateLimiting();
        $this->configureScripts();
        $this->configureDevCommands();
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        URL::forceHttps(app()->isProduction());

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }

    /**
     * Configure what a role may do.
     */
    private function configureGates(): void
    {
        // The gate checks the role only, so admin HTTP routes must use the `admin` middleware group.
        Gate::define('admin', fn (User $user): bool => $user->role === Role::Admin);
    }

    /**
     * Configure the limits for guests. The higher ones are for everyone on the same network together.
     */
    private function configureRateLimiting(): void
    {
        // Only wrong codes count, so that people in a room can load it as often as they like.
        $isWrongCode = fn (Response $response) => $response->getStatusCode() === Response::HTTP_NOT_FOUND;
        // A rejected name must not cost anyone a room. Laravel keeps the exception that a response was made from.
        // Any answer under 400 counts, so a JSON 201 counts as a redirect does.
        $isCreated = fn (Response $response) => $response->getStatusCode() < 400 && ! ($response->exception ?? null);

        RateLimiter::for('room-codes', fn (Request $request) => [
            Limit::perMinute(10)->by(IdentifyGuest::hash($request))->after($isWrongCode),
            Limit::perMinute(50)->by($request->ip())->after($isWrongCode),
        ]);

        RateLimiter::for('new-rooms', fn (Request $request) => [
            Limit::perHour(10)->by(IdentifyGuest::hash($request))->after($isCreated),
            Limit::perHour(50)->by($request->ip())->after($isCreated),
        ]);

        // A game against bots costs more than a room, and a new guest is only a missing cookie away.
        RateLimiter::for('new-games', fn (Request $request) => Limit::perHour(50)->by($request->ip())->after($isCreated));

        // Each new link draws a picture, and a deleted link can be made again, so links count per player.
        RateLimiter::for('new-flight-links', fn (Request $request) => Limit::perHour(20)->by($request->user()?->id ?: $request->ip())->after($isCreated));

        // Pages anyone can open without a game: profiles, shared flights and the guide.
        RateLimiter::for('public-pages', fn (Request $request) => Limit::perMinute(60)->by($request->ip()));

        // The own limit comes with an account or a guest cookie. Without either, visitors share only that of the address.
        RateLimiter::for('lobby', function (Request $request) {
            $visitor = $request->user()->id ?? IdentifyGuest::hashOfCookie($request);

            return [
                Limit::perMinute(600)->by($request->ip()),
                ...($visitor === null ? [] : [Limit::perMinute(60)->by($visitor)]),
            ];
        });

        RateLimiter::for('game-state', fn (Request $request) => [
            Limit::perMinute(180)->by(IdentifyGuest::hash($request)),
            Limit::perMinute(1800)->by($request->ip()),
        ]);

        // A person is the account, whichever browser it is in, or else the guest. The prefixes keep the keys apart.
        foreach (['chat-messages' => 20, 'chat-typing' => 30, 'chat-fetches' => 180] as $name => $perMinute) {
            RateLimiter::for($name, fn (Request $request) => [
                Limit::perMinute($perMinute)->by($request->user() === null ? 'guest:'.IdentifyGuest::hash($request) : "user:{$request->user()->id}"),
                Limit::perMinute($perMinute * 10)->by("ip:{$request->ip()}"),
            ]);
        }
    }

    /**
     * Hold back the scripts on a page that lets its picture go first. app.blade.php decides which page that is, and starts
     * them. Without a preload tag Laravel leaves the script out of the Link header too.
     */
    private function configureScripts(): void
    {
        $isHeld = fn (): bool => request()->attributes->getBoolean('holdsScripts');

        Vite::useScriptTagAttributes(fn (): array => $isHeld() ? ['type' => 'text/plain', 'data-held' => true] : []);
        Vite::usePreloadTagAttributes(fn (?string $src, string $url): array|false => $isHeld() && str_ends_with($url, '.js') ? false : []);
    }

    /**
     * Configure what `php artisan dev` starts, besides its own commands and Reverb, which registers itself.
     */
    private function configureDevCommands(): void
    {
        // By default the worker sleeps for 3 seconds, which is longer than the pause of a bot.
        DevCommands::artisan('queue:listen --tries=1 --timeout=0 --sleep=0.5', 'queue');
        DevCommands::artisan('schedule:work', 'schedule');
    }
}
