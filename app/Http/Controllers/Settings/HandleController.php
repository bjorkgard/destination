<?php

namespace App\Http\Controllers\Settings;

use App\Actions\Players\ChangeHandle;
use App\Avatars\Avatars;
use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\HandleStoreRequest;
use App\Http\Requests\Settings\HandleUpdateRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Fortify\Contracts\LoginResponse;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class HandleController extends Controller
{
    /**
     * Show the page where an account from before handles chooses one.
     */
    public function create(Request $request, Avatars $avatars): Response|RedirectResponse
    {
        if ($request->user()->handle !== null) {
            return to_route('profile.edit');
        }

        return Inertia::render('auth/choose-handle', ['avatars' => $avatars->options($request->user())]);
    }

    /**
     * Store the first handle and avatar, and go on to the page that was asked for, as after logging in.
     */
    public function store(HandleStoreRequest $request, ChangeHandle $changeHandle, LoginResponse $continueAfterLogin): SymfonyResponse
    {
        if ($request->user()->handle !== null) {
            return to_route('profile.edit');
        }

        $request->user()->update(['avatar' => $request->validated('avatar')]);
        $changeHandle->handle($request->user(), $request->validated('handle'));

        // An account from before handles is asked about the guest games after logging in, once it has a handle.
        return $continueAfterLogin->toResponse($request);
    }

    /**
     * Change the handle.
     */
    public function update(HandleUpdateRequest $request, ChangeHandle $changeHandle): RedirectResponse
    {
        $changeHandle->handle($request->user(), $request->validated('handle'));

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Handle changed.')]);

        return to_route('profile.edit');
    }
}
