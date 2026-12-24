<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\AvatarUpdateRequest;
use Illuminate\Http\RedirectResponse;
use Inertia\Inertia;

class AvatarController extends Controller
{
    /**
     * Change the avatar.
     */
    public function update(AvatarUpdateRequest $request): RedirectResponse
    {
        $request->user()->update(['avatar' => $request->validated('avatar')]);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Avatar changed.')]);

        return to_route('profile.edit');
    }
}
