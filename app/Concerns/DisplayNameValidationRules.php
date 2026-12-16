<?php

namespace App\Concerns;

use Closure;
use Illuminate\Support\Str;

trait DisplayNameValidationRules
{
    /**
     * Get the validation rules used to validate the name that others in a room see. Whether it is taken is checked when the seat is.
     *
     * @return array<int, Closure|string>
     */
    protected function displayNameRules(): array
    {
        return ['bail', 'string', 'min:2', 'max:20', 'regex:/^(?:(?=[\p{Lu}\p{Ll}])\p{Latin}|[0-9]| |-)+$/Du', $this->rejectBlockedWords(...)];
    }

    /**
     * Make a run of spaces or hyphens one, so that two names do not differ by how many there are.
     */
    protected function collapseDisplayName(): void
    {
        if (is_string($this->input('name'))) {
            $this->merge(['name' => preg_replace(['/ {2,}/', '/-{2,}/'], [' ', '-'], $this->input('name'))]);
        }
    }

    /**
     * @return array<string, string>
     */
    protected function displayNameMessages(): array
    {
        $length = __('Use 2 to 20 characters.');

        return [
            'name.required' => $length,
            'name.required_without' => $length,
            'name.min' => $length,
            'name.max' => $length,
            'name.regex' => __('Use only letters, digits, spaces and hyphens.'),
        ];
    }

    private function rejectBlockedWords(string $attribute, string $name, Closure $fail): void
    {
        $letters = str_replace([' ', '-'], '', Str::lower($name));

        // The game calls its reader "You", or "Du" in Swedish, so nobody else can have that name.
        if (in_array($letters, ['you', 'du'], true) || Str::contains($letters, config('game.blocked_words'))) {
            $fail(__('Choose another name.'));
        }
    }
}
