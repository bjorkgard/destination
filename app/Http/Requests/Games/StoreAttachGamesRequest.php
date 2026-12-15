<?php

namespace App\Http\Requests\Games;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreAttachGamesRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request. No games means "None of these".
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'games' => ['sometimes', 'list'],
            'games.*' => ['required', 'string', 'distinct'],
            'listed' => ['sometimes', 'list'],
            'listed.*' => ['required', 'string', 'distinct'],
        ];
    }

    /**
     * @return list<string>
     */
    public function listedGameIds(): array
    {
        return $this->validated('listed', []);
    }

    /**
     * @return list<string>
     */
    public function gameIds(): array
    {
        return $this->validated('games', []);
    }
}
