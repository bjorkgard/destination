<?php

namespace App\Http\Responses;

use App\Actions\Players\AttachGuestGames;
use App\Http\Middleware\IdentifyGuest;
use Illuminate\Contracts\Support\Responsable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Fortify\Contracts\LoginResponse;
use Laravel\Fortify\Contracts\RegisterResponse;
use Laravel\Fortify\Contracts\TwoFactorLoginResponse;
use Laravel\Passkeys\Contracts\PasskeyLoginResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * After registering and every way of logging in, asks about the guest games of this browser before the page that was asked
 * for, which stays the intended page. Without any to ask about, answers as Fortify and passkeys do.
 */
final readonly class ContinueAfterLogin implements LoginResponse, PasskeyLoginResponse, RegisterResponse, TwoFactorLoginResponse
{
    public function __construct(private Responsable $default) {}

    /**
     * @param  Request  $request
     */
    public function toResponse($request): Response
    {
        $guestHash = IdentifyGuest::hashOfCookie($request);

        if ($guestHash === null || app(AttachGuestGames::class)->offered($request->user(), $guestHash)->doesntExist()) {
            return $this->default->toResponse($request);
        }

        $url = route('attach-games.create');

        return match (true) {
            ! $request->wantsJson() => redirect($url),
            // The passkey script goes where its answer says. Other JSON clients keep the answer they know.
            $this->default instanceof PasskeyLoginResponse => new JsonResponse(['redirect' => $url]),
            default => $this->default->toResponse($request),
        };
    }
}
