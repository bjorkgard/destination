<?php

use App\Http\Middleware\HandleLocale;
use App\Models\User;
use Illuminate\Support\Collection;
use Symfony\Component\Mailer\SentMessage;

beforeEach(function () {
    $this->withoutVite();
});

/**
 * The subjects of the mail sent so far.
 *
 * @return Collection<int, string>
 */
function sentSubjects(): Collection
{
    return app('mailer')->getSymfonyTransport()->messages()->map(fn (SentMessage $message) => $message->getOriginalMessage()->getSubject());
}

it('follows the browser when it asks for Swedish or English, and is Swedish otherwise', function (?string $header, string $locale) {
    // Without a header of its own, a test request asks for English.
    $this->withHeader('Accept-Language', $header ?? '');

    $this->get(route('home'))
        ->assertSee('<html lang="'.$locale.'"', false)
        ->assertInertia(fn ($page) => $page->where('locale', $locale));
})->with([
    'Swedish' => ['sv-SE,sv;q=0.9', 'sv'],
    'English' => ['en-GB,en;q=0.9', 'en'],
    'English after German' => ['de-DE,de;q=0.9,en;q=0.5', 'en'],
    'German' => ['de-DE,de;q=0.9', 'sv'],
    'none' => [null, 'sv'],
]);

it('sends the texts of the language with the page', function () {
    $this->withHeader('Accept-Language', 'sv')->get(route('home'))
        ->assertInertia(fn ($page) => $page->where('translations.locale', 'sv')->where('translations.texts.Log in', 'Logga in'));
});

it('takes the cookie over the browser, and the account over both', function () {
    $this->withHeader('Accept-Language', 'en')->withCookie(HandleLocale::COOKIE, 'sv');
    $this->get(route('home'))->assertInertia(fn ($page) => $page->where('locale', 'sv'));

    $this->actingAs(User::factory()->create(['locale' => 'en']));
    $this->get(route('home'))->assertInertia(fn ($page) => $page->where('locale', 'en'));
});

it('ignores a cookie with a language the site does not have', function () {
    $this->withHeader('Accept-Language', 'en')->withCookie(HandleLocale::COOKIE, 'de')
        ->get(route('home'))->assertInertia(fn ($page) => $page->where('locale', 'en'));
});

it('asks for the site password in the language of the browser', function () {
    config(['site.password' => 'secret']);

    $this->withHeader('Accept-Language', 'sv')->get(route('site-password.show'))->assertSee('<html lang="sv"', false);
    $this->from(route('site-password.show'))->post(route('site-password.store'), ['password' => 'wrong'])
        ->assertSessionHasErrors(['password' => 'Lösenordet stämmer inte.']);
});

it('lets a guest switch the language, and keeps it in a cookie', function () {
    $this->withHeader('Accept-Language', 'en')->from(route('destination-goteborg.rooms.create'));

    $this->put(route('locale.update'), ['locale' => 'sv'], ['X-Inertia' => 'true'])
        ->assertStatus(409)
        ->assertHeader('X-Inertia-Location', route('destination-goteborg.rooms.create'))
        ->assertCookie(HandleLocale::COOKIE, 'sv');
});

it('lets a guest switch the language before the site password', function () {
    config(['site.password' => 'secret']);

    $this->from(route('site-password.show'))->put(route('locale.update'), ['locale' => 'en'])
        ->assertRedirect(route('site-password.show'))
        ->assertCookie(HandleLocale::COOKIE, 'en');
});

it('saves the language on the account of a player who switches', function () {
    $user = User::factory()->create(['locale' => null]);

    $this->actingAs($user)->from(route('profile.edit'))->put(route('locale.update'), ['locale' => 'en'])
        ->assertRedirect(route('profile.edit'))
        ->assertCookie(HandleLocale::COOKIE, 'en');

    expect($user->refresh()->locale)->toBe('en');
});

it('switches only to a language the site has', function (?string $locale) {
    $user = User::factory()->create(['locale' => null]);

    $this->actingAs($user)->put(route('locale.update'), ['locale' => $locale])
        ->assertSessionHasErrors('locale')
        ->assertCookieMissing(HandleLocale::COOKIE);

    expect($user->refresh()->locale)->toBeNull();
})->with([['de'], [null]]);

it('goes back home after a switch from another site', function () {
    $this->put(route('locale.update'), ['locale' => 'sv'], ['Referer' => 'https://example.com/page'])
        ->assertRedirect(route('home'));
});

it('mails a player in the language of the account', function (string $locale, string $subject) {
    $user = User::factory()->unverified()->create(['locale' => $locale]);

    $this->withHeader('Accept-Language', $locale === 'sv' ? 'en' : 'sv')->actingAs($user)->post(route('verification.send'));
    $this->post(route('logout'));
    $this->post(route('password.email'), ['email' => $user->email]);

    expect(sentSubjects()->all())->toBe([$subject, $locale === 'sv' ? 'Återställ ditt lösenord' : 'Reset your password']);
})->with([
    ['sv', 'Bekräfta din e-postadress'],
    ['en', 'Verify your email address'],
]);

it('mails a player without a language in the language of the request', function () {
    $user = User::factory()->unverified()->create(['locale' => null]);

    $this->withHeader('Accept-Language', 'sv')->actingAs($user)->post(route('verification.send'));

    expect(sentSubjects()->all())->toBe(['Bekräfta din e-postadress']);
});
