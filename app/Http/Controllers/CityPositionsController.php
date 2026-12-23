<?php

namespace App\Http\Controllers;

use Exception;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use UnexpectedValueException;

/**
 * @phpstan-type Vehicle array{kind: 'tram'|'ferry', line: string, lat: float, lon: float}
 */
class CityPositionsController extends Controller
{
    private const string TOKEN_URL = 'https://ext-api.vasttrafik.se/token';

    /** Planera Resa v4: the trams and ferries in the box the city camera sees, at most 200 (its limit). */
    private const string POSITIONS_URL = 'https://ext-api.vasttrafik.se/pr/v4/positions'
        .'?lowerLeftLat=57.67&lowerLeftLong=11.86&upperRightLat=57.73&upperRightLong=12.02'
        .'&transportModes=tram&transportModes=ferry&limit=200';

    private const string POSITIONS_KEY = 'city.positions';

    private const string ASKED_KEY = 'city.positions.asked';

    private const string TOKEN_KEY = 'city.positions.token';

    /** Seconds between two calls upstream, however many browsers ask. */
    private const int REFRESH_SECONDS = 10;

    /** Seconds the last good positions stay for when upstream fails. The browser shows them for 30 s at most. */
    private const int KEEP_SECONDS = 60;

    /** Seconds before its end that a token is let go, so that no call goes out with one about to expire. */
    private const int TOKEN_MARGIN = 60;

    private const int TIMEOUT_SECONDS = 5;

    /**
     * Send the live trams and ferries of the city for the pages that show it, the same for everyone. Upstream is asked at most
     * once every 10 s; when it fails the last good positions go out with their age, or none. Never a secret, never a 500.
     */
    public function show(): JsonResponse
    {
        if (! $this->isOn()) {
            return response()->json(['fetchedAt' => null, 'age' => null, 'vehicles' => []]);
        }

        // Only the request that wins this asks upstream; the rest of the 10 s, everyone gets what is kept.
        if (Cache::add(self::ASKED_KEY, true, self::REFRESH_SECONDS)) {
            $vehicles = $this->fetch();

            if ($vehicles !== null) {
                Cache::put(self::POSITIONS_KEY, ['fetchedAt' => now()->getTimestampMs(), 'vehicles' => $vehicles], self::KEEP_SECONDS);
            }
        }

        /** @var array{fetchedAt: int, vehicles: list<Vehicle>}|null $kept */
        $kept = Cache::get(self::POSITIONS_KEY);

        // The age in milliseconds by the server's clock, so a browser with a wrong clock still knows how old they are.
        return response()->json([
            'fetchedAt' => $kept['fetchedAt'] ?? null,
            'age' => $kept === null ? null : now()->getTimestampMs() - $kept['fetchedAt'],
            'vehicles' => $kept['vehicles'] ?? [],
        ]);
    }

    private function isOn(): bool
    {
        return filled(config('services.vasttrafik.client_id'))
            && filled(config('services.vasttrafik.secret'))
            && filled(config('services.vasttrafik.auth_key'));
    }

    /**
     * The trams and ferries upstream has now, or null when it cannot say. Only the kind of failure is logged, never a
     * message or body, which could carry a credential.
     *
     * @return list<Vehicle>|null
     */
    private function fetch(): ?array
    {
        $step = 'token';

        try {
            $token = $this->token();
            $step = 'positions';
            $response = Http::timeout(self::TIMEOUT_SECONDS)->withToken($token)->get(self::POSITIONS_URL);

            if ($response->unauthorized() || $response->forbidden()) {
                Cache::forget(self::TOKEN_KEY);
            }

            $journeys = $response->throw()->json();

            if (! is_array($journeys)) {
                throw new UnexpectedValueException;
            }
        } catch (Exception $exception) {
            Log::warning('Live city positions unavailable', [
                'step' => $step,
                'exception' => $exception::class,
                'status' => $exception instanceof RequestException ? $exception->response->status() : null,
            ]);

            return null;
        }

        $vehicles = [];

        foreach ($journeys as $journey) {
            $kind = $journey['line']['transportMode'] ?? null;

            if (in_array($kind, ['tram', 'ferry'], true) && is_numeric($journey['latitude'] ?? null) && is_numeric($journey['longitude'] ?? null)) {
                $vehicles[] = [
                    'kind' => $kind,
                    'line' => is_scalar($journey['line']['name'] ?? null) ? (string) $journey['line']['name'] : '',
                    'lat' => (float) $journey['latitude'],
                    'lon' => (float) $journey['longitude'],
                ];
            }
        }

        return $vehicles;
    }

    /**
     * An access token by the OAuth 2 client credentials grant, kept until shortly before it expires (Västtrafik asks
     * for no new token while one is valid). The auth key is base64 of client id and secret, as the portal gives it.
     */
    private function token(): string
    {
        $token = Cache::get(self::TOKEN_KEY);

        if (is_string($token)) {
            return $token;
        }

        $response = Http::timeout(self::TIMEOUT_SECONDS)
            ->withToken((string) config('services.vasttrafik.auth_key'), 'Basic')
            ->asForm()
            ->post(self::TOKEN_URL, ['grant_type' => 'client_credentials'])
            ->throw();
        $token = $response->json('access_token');

        if (! is_string($token) || $token === '') {
            throw new UnexpectedValueException;
        }

        Cache::put(self::TOKEN_KEY, $token, max((int) $response->json('expires_in') - self::TOKEN_MARGIN, 1));

        return $token;
    }
}
