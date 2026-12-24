<?php

namespace App\Actions\Fortify;

use App\Concerns\HandleValidationRules;
use App\Concerns\PasswordValidationRules;
use App\Concerns\ProfileValidationRules;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Laravel\Fortify\Contracts\CreatesNewUsers;

class CreateNewUser implements CreatesNewUsers
{
    use HandleValidationRules, PasswordValidationRules, ProfileValidationRules;

    /**
     * Validate and create a newly registered user.
     *
     * @param  array<string, string>  $input
     */
    public function create(array $input): User
    {
        Validator::make($input, [
            ...$this->profileRules(),
            'password' => $this->passwordRules(),
            'handle' => $this->handleRules(),
            'avatar' => $this->avatarRules(null),
        ], $this->handleMessages())->validate();

        try {
            return User::create([
                'name' => $input['name'],
                'email' => $input['email'],
                'password' => $input['password'],
                'handle' => $input['handle'],
                'avatar' => $input['avatar'],
            ]);
        } catch (UniqueConstraintViolationException $exception) {
            // The email was checked above, so it is the handle that someone took in the meantime.
            throw User::query()->where('handle_key', Str::lower($input['handle']))->exists() ? $this->takenHandleException() : $exception;
        }
    }
}
