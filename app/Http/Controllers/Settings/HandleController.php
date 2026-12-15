<?php

namespace App\Http\Controllers\Settings;

use App\Actions\Players\ChangeHandle;
use App\Enums\Avatar;
use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\HandleStoreRequest;
use App\Http\Requests\Settings\HandleUpdateRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class HandleController extends Controller
{
    /**
     * Show the page where an account from before handles chooses one.
     */
    public function create(Request $request): Response|RedirectResponse
    {
        if ($request->user()->handle !== null) {
            return to_route('profile.edit');
        }

        return Inertia::render('auth/choose-handle', ['avatars' => Avatar::options()]);
    }

    /**
     * Store the first handle and avatar, and go on to the page that was asked for.
     */
    public function store(HandleStoreRequest $request, ChangeHandle $changeHandle): RedirectResponse
    {
        if ($request->user()->handle !== null) {
            return to_route('profile.edit');
        }

        $request->user()->update(['avatar' => $request->validated('avatar')]);
        $changeHandle->handle($request->user(), $request->validated('handle'));

        return redirect()->intended(route('dashboard', absolute: false));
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
