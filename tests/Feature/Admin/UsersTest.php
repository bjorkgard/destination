<?php

use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function () {
    $this->withoutVite();
    $this->admin = User::factory()->admin()->create(['handle' => 'Boss', 'email' => 'boss@example.org', 'created_at' => '2020-01-01']);
    $this->actingAs($this->admin);
});

/**
 * The handles in the list, from the top.
 *
 * @return list<string|null>
 */
function listedHandles(TestResponse $response): array
{
    return array_column($response->assertOk()->inertiaPage()['props']['users'], 'handle');
}

it('shows an admin each user with what the list needs, and nothing hidden', function () {
    $anna = User::factory()->betaTester()->unverified()->create(['handle' => 'Anna', 'email' => 'anna@example.com', 'created_at' => '2026-12-03 10:00:00']);
    GameSeat::factory()->create(['user_id' => $anna->id, 'finished_at' => now()]);

    $page = $this->get('/admin/users')->assertOk()->inertiaPage();

    expect($page['component'])->toBe('admin/users')
        ->and($page['props']['users'][0])->toBe([
            'id' => $anna->id,
            'handle' => 'Anna',
            'email' => 'anna@example.com',
            'isVerified' => false,
            'role' => 'player',
            'hasBetaAccess' => true,
            'gamesPlayed' => 1,
            'createdAt' => '2026-12-03T10:00:00+00:00',
        ])
        ->and($page['props']['users'][1])->toMatchArray(['handle' => 'Boss', 'isVerified' => true, 'role' => 'admin', 'hasBetaAccess' => false, 'gamesPlayed' => 0])
        ->and($page['props']['pagination'])->toBe(['total' => 2, 'page' => 1, 'lastPage' => 1, 'previousUrl' => null, 'nextUrl' => null])
        ->and($page['props']['search'])->toBe('');
});

it('lists an account without a handle', function () {
    User::factory()->withoutHandle()->create(['email' => 'old@example.com']);

    expect($this->get(route('admin.users.index'))->inertiaPage()['props']['users'][0])->toMatchArray(['handle' => null, 'email' => 'old@example.com']);
});

it('answers a player with 403', function () {
    $this->actingAs(User::factory()->create())->get(route('admin.users.index'))->assertForbidden();
});

it('sends a guest to the login', function () {
    auth()->logout();

    $this->get(route('admin.users.index'))->assertRedirect(route('login'));
});

it('counts finished seats only', function () {
    $anna = User::factory()->create();
    GameSeat::factory()->count(2)->create(['user_id' => $anna->id, 'finished_at' => now()]);
    GameSeat::factory()->create(['user_id' => $anna->id, 'finished_at' => null]);
    GameSeat::factory()->create(['finished_at' => now()]);

    expect($this->get(route('admin.users.index'))->inertiaPage()['props']['users'][0]['gamesPlayed'])->toBe(2);
});

it('puts the newest account first, and the highest id first among accounts of the same second', function () {
    User::factory()->create(['handle' => 'Oldest', 'created_at' => '2026-01-01']);
    User::factory()->create(['handle' => 'Newest', 'created_at' => '2026-03-01']);
    User::factory()->create(['handle' => 'Tie-one', 'created_at' => '2026-02-01']);
    User::factory()->create(['handle' => 'Tie-two', 'created_at' => '2026-02-01']);

    expect(listedHandles($this->get(route('admin.users.index'))))->toBe(['Newest', 'Tie-two', 'Tie-one', 'Oldest', 'Boss']);
});

it('finds users by a part of the handle or the email, whatever the case', function (string $search, array $handles) {
    User::factory()->create(['handle' => 'Anna', 'email' => 'first@example.com', 'created_at' => '2026-01-03']);
    User::factory()->create(['handle' => 'Åsa', 'email' => 'second@example.com', 'created_at' => '2026-01-02']);
    User::factory()->create(['handle' => 'Kim', 'email' => 'joanna@example.net', 'created_at' => '2026-01-01']);

    $response = $this->get(route('admin.users.index', ['search' => $search]));

    expect(listedHandles($response))->toBe($handles)
        ->and($response->inertiaPage()['props']['pagination']['total'])->toBe(count($handles))
        ->and($response->inertiaPage()['props']['search'])->toBe(trim($search));
})->with([
    'a handle and an email' => ['ANNA', ['Anna', 'Kim']],
    'a Swedish letter' => ['ÅSA', ['Åsa']],
    'an email' => ['Second@Example', ['Åsa']],
    'spaces around it' => ['  kim  ', ['Kim']],
    'nothing' => ['', ['Anna', 'Åsa', 'Kim', 'Boss']],
    'only spaces' => ['   ', ['Anna', 'Åsa', 'Kim', 'Boss']],
    'no match' => ['nobody', []],
]);

it('takes the signs of a pattern as they are written', function (string $sign) {
    User::factory()->create(['handle' => 'Signed', 'email' => "with{$sign}sign@example.com"]);
    User::factory()->create(['handle' => 'Plain', 'email' => 'withXsign@example.com']);

    expect(listedHandles($this->get(route('admin.users.index', ['search' => "with{$sign}sign"]))))->toBe(['Signed'])
        ->and(listedHandles($this->get(route('admin.users.index', ['search' => $sign]))))->toBe(['Signed']);
})->with(['%', '_', '!', '\\']);

it('sends a search that is too long to the list with its error, wherever it came from', function () {
    $this->get(route('profile.edit'));

    $this->get(route('admin.users.index', ['search' => str_repeat('a', 256), 'page' => 2]), ['Referer' => route('profile.edit')])
        ->assertRedirect(route('admin.users.index'));

    $this->get(route('admin.users.index'))->assertOk()->assertInertia(fn (Assert $page) => $page->has('errors.search')->has('users', 1));
});

it('says in Swedish that a search is too long', function () {
    $this->followingRedirects()->get(route('admin.users.index', ['search' => str_repeat('a', 256)]), ['Accept-Language' => 'sv'])
        ->assertInertia(fn (Assert $page) => $page->where('errors.search', 'Sökningen får ha högst 255 tecken.'));
});

it('sends a search that is not valid UTF-8 to the list with its error', function (string $locale, string $error) {
    $this->get('/admin/users?search=%FF', ['Accept-Language' => $locale])->assertRedirect(route('admin.users.index'));

    // What cannot be stored would lose the whole session, and with it the login.
    expect(session()->getHandler()->read(session()->getId()))->toBeJson();

    $this->get(route('admin.users.index'), ['Accept-Language' => $locale])->assertOk()
        ->assertInertia(fn (Assert $page) => $page->where('errors.search', $error)->where('search', '')->has('users', 1));
})->with([
    'English' => ['en', 'The search field must be encoded in UTF-8.'],
    'Swedish' => ['sv', 'Sökningen måste vara kodad som UTF-8.'],
]);

it('accepts a search of 255 characters', function () {
    expect(listedHandles($this->get(route('admin.users.index', ['search' => str_repeat('å', 255)]))))->toBe([]);
});

it('shows 50 users per page, and the nearest page to the one asked for', function (mixed $asked, int $page, int $rows) {
    User::factory()->count(100)->create();

    $props = $this->get(route('admin.users.index', ['page' => $asked]))->assertOk()->inertiaPage()['props'];

    expect($props['pagination'])->toMatchArray(['total' => 101, 'page' => $page, 'lastPage' => 3])
        ->and($props['users'])->toHaveCount($rows);
})->with([
    'the first' => [1, 1, 50],
    'the last' => [3, 3, 1],
    'after the last' => [4, 3, 1],
    'the largest number' => [PHP_INT_MAX, 3, 1],
    'more than the largest number' => ['99999999999999999999999', 3, 1],
    'zero' => [0, 1, 50],
    'negative' => [-1, 1, 50],
    'a fraction' => ['2.5', 1, 50],
    'letters' => ['two', 1, 50],
    'a list' => [['2'], 1, 50],
]);

it('answers a search without a match on page 3 with an empty first page', function () {
    $props = $this->get(route('admin.users.index', ['search' => 'nobody', 'page' => 3]))->assertOk()->inertiaPage()['props'];

    expect($props['users'])->toBe([])
        ->and($props['pagination'])->toBe(['total' => 0, 'page' => 1, 'lastPage' => 1, 'previousUrl' => null, 'nextUrl' => null]);
});

it('keeps the search in the links to other pages', function () {
    User::factory()->count(101)->sequence(fn ($sequence) => ['email' => "a&b{$sequence->index}@example.com"])->create();

    $pagination = $this->get(route('admin.users.index', ['search' => 'a&b', 'page' => 2]))->inertiaPage()['props']['pagination'];

    expect($pagination['previousUrl'])->toBe(route('admin.users.index', ['search' => 'a&b', 'page' => 1]))
        ->and($pagination['nextUrl'])->toBe(route('admin.users.index', ['search' => 'a&b', 'page' => 3]));
});

it('asks the database as often for many users as for one', function () {
    $queries = function (): int {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->get(route('admin.users.index'))->assertOk();

        return count(DB::getQueryLog());
    };
    $few = $queries();
    User::factory()->count(20)->has(GameSeat::factory(), 'seats')->create();

    expect($queries())->toBe($few);
});
