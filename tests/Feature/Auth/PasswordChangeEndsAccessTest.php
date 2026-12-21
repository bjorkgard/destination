<?php

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Illuminate\Testing\TestResponse;
use Laravel\Fortify\Features;
use Laravel\Passkeys\Support\WebAuthn;
use ParagonIE\ConstantTime\Base64UrlSafe;
use Symfony\Component\Uid\Uuid;
use Webauthn\CredentialRecord;
use Webauthn\TrustPath\EmptyTrustPath;

beforeEach(function () {
    $this->skipUnlessFortifyHas(Features::resetPasswords());

    config(['session.driver' => 'database']);
});

/**
 * Forget what the last request left in memory, so that the next one comes from the browser with this session, or from a new browser.
 */
function useBrowser(?string $session = null): void
{
    Auth::forgetGuards();
    // The session table gets its user from this one.
    app()->forgetInstance('auth.driver');
    session()->flush();
    session()->setId($session);
    test()->withCookie(config()->string('session.cookie'), session()->getId());
}

function logInFromNewBrowser(User $user, string $password = 'password'): string
{
    useBrowser();
    test()->post(route('login.store'), ['email' => $user->email, 'password' => $password])->assertSessionHasNoErrors();

    return session()->getId();
}

function resetPasswordFromNewBrowser(User $user): void
{
    useBrowser();
    test()->post(route('password.update'), [
        'token' => Password::createToken($user),
        'email' => $user->email,
        'password' => 'new-password',
        'password_confirmation' => 'new-password',
    ])->assertSessionHasNoErrors()->assertRedirect(route('login'));
}

/**
 * Register a passkey on the account and return its private key.
 */
function registerPasskey(User $user, string $credentialId): OpenSSLAsymmetricKey
{
    $key = openssl_pkey_new(['private_key_type' => OPENSSL_KEYTYPE_EC, 'curve_name' => 'prime256v1']);
    ['x' => $x, 'y' => $y] = openssl_pkey_get_details($key)['ec'];

    // The public key as a COSE map: EC2, ES256, P-256, x and y.
    $publicKey = hex2bin('a5010203262001215820').str_pad($x, 32, "\0", STR_PAD_LEFT).hex2bin('225820').str_pad($y, 32, "\0", STR_PAD_LEFT);

    $record = CredentialRecord::create($credentialId, 'public-key', [], 'none', EmptyTrustPath::create(), Uuid::fromString('00000000-0000-0000-0000-000000000000'), $publicKey, $user->getPasskeyUserHandle(), 0);

    $user->passkeys()->create([
        'name' => 'Phone',
        'credential_id' => Base64UrlSafe::encodeUnpadded($credentialId),
        'credential' => json_decode(WebAuthn::toJson($record), true),
    ]);

    return $key;
}

function logInWithPasskey(string $credentialId, OpenSSLAsymmetricKey $key): TestResponse
{
    useBrowser();
    $challenge = test()->getJson(route('passkey.login-options'))->assertOk()->json('options.challenge');

    $clientData = json_encode(['type' => 'webauthn.get', 'challenge' => $challenge, 'origin' => config('app.url'), 'crossOrigin' => false], JSON_UNESCAPED_SLASHES);
    // User present and verified, from an authenticator that keeps no counter, as synced passkeys do.
    $authenticatorData = hash('sha256', parse_url(config('app.url'), PHP_URL_HOST), true)."\x05".pack('N', 0);
    openssl_sign($authenticatorData.hash('sha256', $clientData, true), $signature, $key, OPENSSL_ALGO_SHA256);

    return test()->postJson(route('passkey.login'), ['credential' => [
        'id' => Base64UrlSafe::encodeUnpadded($credentialId),
        'rawId' => Base64UrlSafe::encodeUnpadded($credentialId),
        'type' => 'public-key',
        'response' => [
            'clientDataJSON' => Base64UrlSafe::encodeUnpadded($clientData),
            'authenticatorData' => Base64UrlSafe::encodeUnpadded($authenticatorData),
            'signature' => Base64UrlSafe::encodeUnpadded($signature),
        ],
    ]]);
}

test('a password reset ends the sessions that were signed in, and no one else\'s', function () {
    $user = User::factory()->create();
    $other = User::factory()->create();
    $session = logInFromNewBrowser($user);
    $otherSession = logInFromNewBrowser($other);

    useBrowser($session);
    $this->get(route('profile.edit'))->assertOk();

    resetPasswordFromNewBrowser($user);

    useBrowser($otherSession);
    $this->get(route('profile.edit'))->assertOk();
    useBrowser($session);
    $this->get(route('profile.edit'))->assertRedirect(route('login'));
});

test('a passkey from before a password reset no longer signs in, and no one else loses theirs', function () {
    $user = User::factory()->create();
    $other = User::factory()->create();
    registerPasskey($other, 'credential-of-another');
    $key = registerPasskey($user, 'credential-of-the-phone');

    logInWithPasskey('credential-of-the-phone', $key)->assertSuccessful();
    $this->assertAuthenticatedAs($user);

    resetPasswordFromNewBrowser($user);

    logInWithPasskey('credential-of-the-phone', $key)->assertUnprocessable();
    $this->assertGuest();
    expect($other->passkeys()->count())->toBe(1);
});

test('a password change in settings ends the other sessions and keeps this one and the passkeys', function () {
    $user = User::factory()->create();
    registerPasskey($user, 'credential-of-the-phone');
    $first = logInFromNewBrowser($user);
    $second = logInFromNewBrowser($user);
    $otherSession = logInFromNewBrowser(User::factory()->create());

    useBrowser($second);
    $this->put(route('user-password.update'), [
        'current_password' => 'password',
        'password' => 'new-password',
        'password_confirmation' => 'new-password',
    ])->assertSessionHasNoErrors();

    useBrowser($first);
    $this->get(route('profile.edit'))->assertRedirect(route('login'));
    useBrowser($second);
    $this->get(route('profile.edit'))->assertOk();
    useBrowser($otherSession);
    $this->get(route('profile.edit'))->assertOk();
    expect($user->passkeys()->count())->toBe(1);
});

/**
 * Give the password and stop at the two-factor challenge. Returns the session that waits there.
 */
function waitAtChallenge(User $user): string
{
    useBrowser();
    test()->post(route('login.store'), ['email' => $user->email, 'password' => 'password'])->assertRedirect(route('two-factor.login'));

    return session()->getId();
}

test('a login that waits at the two-factor challenge cannot finish after a password reset', function () {
    $user = User::factory()->withTwoFactor()->create();
    $waiting = waitAtChallenge($user);

    resetPasswordFromNewBrowser($user);

    useBrowser($waiting);
    $this->get(route('two-factor.login'))->assertRedirect(route('login'));
    useBrowser($waiting);
    $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1']);
    $this->assertGuest();
});

test('a login that waits at the two-factor challenge cannot finish after a password change in settings', function () {
    $user = User::factory()->create([
        'two_factor_secret' => encrypt('secret'),
        'two_factor_recovery_codes' => encrypt(json_encode(['recovery-code-1', 'recovery-code-2'])),
        'two_factor_confirmed_at' => now(),
    ]);
    $waiting = waitAtChallenge($user);
    waitAtChallenge($user);
    $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect();
    $this->assertAuthenticatedAs($user);

    $this->put(route('user-password.update'), [
        'current_password' => 'password',
        'password' => 'new-password',
        'password_confirmation' => 'new-password',
    ])->assertSessionHasNoErrors();

    useBrowser($waiting);
    $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-2']);
    $this->assertGuest();
});

test('a login that waits at the two-factor challenge signs in when the password has not changed', function () {
    $user = User::factory()->withTwoFactor()->create();
    waitAtChallenge($user);

    $this->post(route('two-factor.login.store'), ['recovery_code' => 'recovery-code-1'])->assertRedirect();
    $this->assertAuthenticatedAs($user);
});

function keepSessionsInTheirOwnDatabase(): void
{
    config([
        'database.connections.sessions' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => ''],
        'session.connection' => 'sessions',
    ]);
    Schema::connection('sessions')->create('sessions', function (Blueprint $table) {
        $table->string('id')->primary();
        $table->foreignId('user_id')->nullable();
        $table->string('ip_address')->nullable();
        $table->text('user_agent')->nullable();
        $table->longText('payload');
        $table->integer('last_activity');
    });
}

test('old sessions also end when sessions have their own database connection', function () {
    keepSessionsInTheirOwnDatabase();
    $user = User::factory()->create();

    $first = logInFromNewBrowser($user);
    $second = logInFromNewBrowser($user);
    useBrowser($second);
    $this->put(route('user-password.update'), [
        'current_password' => 'password',
        'password' => 'changed-password',
        'password_confirmation' => 'changed-password',
    ])->assertSessionHasNoErrors();
    useBrowser($first);
    $this->get(route('profile.edit'))->assertRedirect(route('login'));
    useBrowser($second);
    $this->get(route('profile.edit'))->assertOk();

    resetPasswordFromNewBrowser($user);
    useBrowser($second);
    $this->get(route('profile.edit'))->assertRedirect(route('login'));
});

test('a deleted account takes its sessions with it when sessions have their own database connection', function () {
    keepSessionsInTheirOwnDatabase();
    $user = User::factory()->create();
    $other = User::factory()->create();
    logInFromNewBrowser($other);
    logInFromNewBrowser($user);
    logInFromNewBrowser($user);

    $this->delete(route('profile.destroy'), ['password' => 'password'])->assertSessionHasNoErrors();

    expect(DB::connection('sessions')->table('sessions')->whereNotNull('user_id')->pluck('user_id')->all())->toBe([$other->id]);
});
