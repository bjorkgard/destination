<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class UserIndexRequest extends FormRequest
{
    /**
     * Where a refused search goes. Never back to where the admin came from.
     *
     * @var string
     */
    protected $redirectRoute = 'admin.users.index';

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<mixed>>
     */
    public function rules(): array
    {
        return [
            'search' => ['nullable', 'string', 'encoding:UTF-8', 'max:255'],
        ];
    }

    /**
     * What to look for, as typed, or an empty string for everyone. TrimStrings has trimmed it.
     */
    public function search(): string
    {
        return $this->validated('search') ?? '';
    }

    /**
     * The page asked for. Anything but a positive whole number is page 1, and a number too large for PHP is its largest.
     */
    public function page(): int
    {
        $page = $this->query('page');

        return is_string($page) && ctype_digit($page) ? max(1, (int) $page) : 1;
    }
}
