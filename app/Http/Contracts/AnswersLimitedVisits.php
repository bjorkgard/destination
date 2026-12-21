<?php

namespace App\Http\Contracts;

use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * A controller with its own page for an HTML visit that a rate limit stopped. The exception handler builds the
 * controller to ask it, so an implementer does no work in its constructor.
 */
interface AnswersLimitedVisits
{
    /**
     * The answer to a limited GET of one of this controller's routes, or null to keep the usual 429.
     */
    public function limited(Request $request): ?Response;
}
