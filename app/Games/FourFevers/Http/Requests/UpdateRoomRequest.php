<?php

namespace App\Games\FourFevers\Http\Requests;

use App\Games\FourFevers\Difficulty;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateRoomRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'difficulty' => ['required', Rule::enum(Difficulty::class)],
        ];
    }

    public function difficulty(): Difficulty
    {
        return Difficulty::from($this->validated('difficulty'));
    }
}
