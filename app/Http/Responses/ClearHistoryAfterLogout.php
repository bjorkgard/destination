<?php

namespace App\Http\Responses;

use Illuminate\Contracts\Support\Responsable;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Laravel\Fortify\Contracts\LogoutResponse;
use Symfony\Component\HttpFoundation\Response;

/**
 * After log out, tells the next page to make the encrypted pages in the browser's history unreadable. The old session is
 * gone by now, so the mark lies in the new one. Otherwise answers as Fortify does.
 */
final readonly class ClearHistoryAfterLogout implements LogoutResponse
{
    public function __construct(private Responsable $default) {}

    /**
     * @param  Request  $request
     */
    public function toResponse($request): Response
    {
        Inertia::clearHistory();

        return $this->default->toResponse($request);
    }
}
