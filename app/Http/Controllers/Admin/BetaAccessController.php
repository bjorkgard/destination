<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\BetaAccessUpdateRequest;
use App\Models\User;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;

class BetaAccessController extends Controller
{
    /**
     * Give a user beta access or take it away. The ID is not a bound model, which would be looked up before the admin check
     * and tell a player which IDs exist, and it stays a string, since it may be larger than any integer.
     */
    public function update(BetaAccessUpdateRequest $request, string $user): Response
    {
        $hasBetaAccess = $request->boolean('has_beta_access');

        // One statement, so that of two admins at once only the one who changed it is logged.
        $changed = User::query()->whereKey($user)->where('has_beta_access', ! $hasBetaAccess)->update(['has_beta_access' => $hasBetaAccess]);

        if ($changed === 1) {
            Log::info('Beta access changed.', [
                'admin_id' => $request->user()->id,
                'user_id' => (int) $user,
                'has_beta_access' => $hasBetaAccess,
            ]);
        } else {
            abort_unless(User::query()->whereKey($user)->exists(), 404);
        }

        return response()->noContent();
    }
}
