<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\UserIndexRequest;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    private const int PER_PAGE = 50;

    /**
     * List the users, newest first, or those whose handle or email holds the search.
     */
    public function index(UserIndexRequest $request): Response
    {
        $search = $request->search();
        // MySQL and SQLite do not agree on an escape character, so the query names its own.
        $pattern = '%'.str_replace(['!', '%', '_'], ['!!', '!%', '!_'], Str::lower($search)).'%';

        $query = User::query()->when($search !== '', fn (Builder $query) => $query->where(
            fn (Builder $query) => $query->whereRaw("handle_key like ? escape '!'", [$pattern])->orWhereRaw("email like ? escape '!'", [$pattern]),
        ));

        // Counted first, so that a page after the last one becomes the last.
        $total = $query->count();
        $page = min($request->page(), max(1, (int) ceil($total / self::PER_PAGE)));

        $users = $query
            ->select(['id', 'handle', 'email', 'email_verified_at', 'role', 'has_beta_access', 'created_at'])
            ->withCount(['seats' => fn (Builder $seats) => $seats->whereNotNull('finished_at')])
            ->latest()
            ->latest('id')
            ->paginate(self::PER_PAGE, page: $page, total: $total)
            ->withPath(route('admin.users.index'))
            ->appends($search === '' ? [] : ['search' => $search]);

        return Inertia::render('admin/users', [
            // Only what the list shows, never the whole account.
            'users' => array_map(fn (User $user) => [
                'id' => $user->id,
                'handle' => $user->handle,
                'email' => $user->email,
                'isVerified' => $user->hasVerifiedEmail(),
                'role' => $user->role->value,
                'hasBetaAccess' => $user->has_beta_access,
                'gamesPlayed' => $user->seats_count,
                'createdAt' => $user->created_at?->toIso8601String(),
            ], $users->items()),
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'lastPage' => $users->lastPage(),
                'previousUrl' => $users->previousPageUrl(),
                'nextUrl' => $users->nextPageUrl(),
            ],
            'search' => $search,
        ]);
    }
}
