<?php

use Illuminate\Support\Facades\File;
use Symfony\Component\Finder\SplFileInfo;

/**
 * Keys that only the framework and packages use: the mails, the error pages and the messages of logging in.
 */
const FRAMEWORK_KEYS = [
    'Verify your email address', 'Please click the button below to verify your email address.', 'Verify Email Address',
    'If you did not create an account, no further action is required.', 'Reset your password',
    'You are receiving this email because we received a password reset request for your account.', 'Reset Password',
    'This password reset link will expire in :count minutes.', 'If you did not request a password reset, no further action is required.',
    'Hello!', 'Whoops!', 'Regards,', 'All rights reserved.',
    "If you're having trouble clicking the \":actionText\" button, copy and paste the URL below\ninto your web browser:",
    'Unauthorized', 'Forbidden', 'Not Found', 'Page Expired', 'Too Many Requests', 'Server Error', 'Service Unavailable',
    'The provided password was incorrect.', 'The provided two factor authentication code was invalid.',
    'The provided two factor recovery code was invalid.', 'Invalid credential format.',
    'Passkey not recognized. It may have been removed from your account.', 'Passkey registration session expired. Please try again.',
    'Passkey verification session expired. Please try again.', 'Unable to register passkey. Please try again.',
    'Unable to register this passkey.', 'Unable to sign in with this account.', 'Unable to verify passkey. Please try again.',
];

/** A call to __(), trans_choice(), t() or tc() with its first argument. */
const TRANSLATION_CALL = '/(?<![\w$.>:])(?<!function )(?:__|trans_choice|t|tc)\(\s*/';

/**
 * Every file that can ask for a text.
 *
 * @return list<SplFileInfo>
 */
function translatedFiles(): array
{
    $files = [...File::allFiles(app_path()), ...File::allFiles(resource_path('views')), ...File::allFiles(resource_path('js'))];

    return array_values(array_filter($files, fn (SplFileInfo $file) => ! preg_match('#^(actions|routes|wayfinder)/|\.test\.ts$#', str_replace(resource_path('js').'/', '', $file->getPathname()))));
}

/**
 * The first argument of every call, as written, by file. A key that is not a plain string is kept as null.
 *
 * @return array<string, list<string|null>>
 */
function translationKeys(): array
{
    $keys = [];

    foreach (translatedFiles() as $file) {
        $source = $file->getContents();
        preg_match_all(TRANSLATION_CALL, $source, $calls, PREG_OFFSET_CAPTURE);

        foreach ($calls[0] as [$call, $offset]) {
            $rest = substr($source, $offset + strlen($call));
            $keys[$file->getRelativePathname()][] = preg_match('/^([\'"])((?:\\\\.|(?!\1).)*)\1\s*[,)]/s', $rest, $string)
                ? stripcslashes($string[2])
                : null;
        }
    }

    return $keys;
}

/**
 * @return array<string, string>
 */
function swedish(): array
{
    return json_decode(File::get(lang_path('sv.json')), true, flags: JSON_THROW_ON_ERROR);
}

it('asks for every text by a plain string', function () {
    $dynamic = array_keys(array_filter(translationKeys(), fn (array $keys) => in_array(null, $keys, true)));

    expect($dynamic)->toBe([]);
});

it('has a Swedish text for every key', function () {
    $missing = array_diff(array_merge(...array_values(translationKeys())), array_keys(swedish()));

    expect(array_values(array_unique($missing)))->toBe([]);
});

it('has no Swedish text that nothing asks for', function () {
    $unused = array_diff(array_keys(swedish()), array_merge(...array_values(translationKeys())), FRAMEWORK_KEYS);

    expect(array_values($unused))->toBe([]);
});

it('keeps every placeholder and every form in Swedish', function () {
    $placeholders = fn (string $text) => collect(preg_match_all('/(?<!\w):([a-zA-Z]+)/', $text, $matches) ? $matches[1] : [])->unique()->sort()->values()->all();

    foreach (swedish() as $key => $text) {
        expect($placeholders($text))->toBe($placeholders($key), $key)
            ->and(substr_count($text, '|'))->toBe(substr_count($key, '|'), $key);
    }
});
