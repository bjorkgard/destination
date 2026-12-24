<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\AvatarUpdateRequest;
use Illuminate\Http\RedirectResponse;

class AvatarController extends Controller
{
    /**
     * Change the avatar.
     */
    public function update(AvatarUpdateRequest $request): RedirectResponse
    {
        $request->user()->update(['avatar' => $request->validated('avatar')]);

        return to_route('profile.edit');
    }
}
