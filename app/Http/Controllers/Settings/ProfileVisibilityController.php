<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\ProfileVisibilityUpdateRequest;
use Illuminate\Http\RedirectResponse;

class ProfileVisibilityController extends Controller
{
    /**
     * Make the profile public or private, from settings or after a win, and go back there.
     */
    public function update(ProfileVisibilityUpdateRequest $request): RedirectResponse
    {
        $request->user()->forceFill(['profile_is_public' => $request->boolean('profile_is_public')])->save();

        return back();
    }
}
