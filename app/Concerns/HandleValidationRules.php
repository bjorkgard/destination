<?php

namespace App\Concerns;

use App\Avatars\Avatars;
use App\Models\ReleasedHandle;
use App\Models\User;
use Closure;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\In;
use Illuminate\Validation\ValidationException;

trait HandleValidationRules
{
    /**
     * Get the validation rules used to validate the handle that a player is known by. Only the listed characters pass, so
     * a letter with a combining mark, which looks like å, ä or ö, does not.
     *
     * @return array<int, Closure|string>
     */
    protected function handleRules(?User $user = null): array
    {
        return [
            'bail', 'required', 'string', 'regex:/^[a-zA-Z0-9åäöÅÄÖ-]{3,20}$/Du', $this->rejectBlockedHandle(...), $this->rejectTakenHandle($user),
        ];
    }

    /**
     * Get the validation rules for an avatar that the user, or a guest, may pick.
     *
     * @return array<int, In|string>
     */
    protected function avatarRules(?User $user): array
    {
        return ['required', Rule::in(array_column(app(Avatars::class)->options($user), 'value'))];
    }

    /**
     * @return array<string, string>
     */
    protected function handleMessages(): array
    {
        $format = __('Use 3 to 20 characters: letters a to z, å, ä, ö, digits or hyphens.');

        return [
            'handle.required' => $format,
            'handle.string' => $format,
            'handle.regex' => $format,
            ...$this->avatarMessages(),
        ];
    }

    /**
     * @return array<string, string>
     */
    protected function avatarMessages(): array
    {
        return [
            'avatar.required' => __('Choose an avatar.'),
            'avatar.in' => __('Choose an avatar.'),
        ];
    }

    /**
     * The error for a handle that someone took after it was checked.
     */
    protected function takenHandleException(): ValidationException
    {
        return ValidationException::withMessages(['handle' => __('That handle is taken. Choose another.')]);
    }

    /**
     * Reject what the filter for display names rejects.
     */
    private function rejectBlockedHandle(string $attribute, string $handle, Closure $fail): void
    {
        $letters = str_replace('-', '', Str::lower($handle));

        if ($letters === 'you' || Str::contains($letters, config('game.blocked_words'))) {
            $fail(__('Choose another name.'));
        }
    }

    /**
     * Reject a handle that someone has, had or that is reserved, in any case. The own handle written another way is free.
     */
    private function rejectTakenHandle(?User $user): Closure
    {
        return function (string $attribute, string $handle, Closure $fail) use ($user) {
            $key = Str::lower($handle);

            if ($user !== null && $key === $user->handle_key) {
                return;
            }

            if (in_array(str_replace('-', '', $key), config('players.reserved_handles'), true)
                || User::query()->where('handle_key', $key)->exists()
                || ReleasedHandle::isReleased($handle)) {
                $fail(__('That handle is taken. Choose another.'));
            }
        };
    }
}
