<?php

namespace App\Games\FourFevers\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StorePauseRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request. ChangePause checks that the person holds an event.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer'],
            // True for "Wait", and false for "Do not play".
            'wait' => ['required', 'boolean'],
        ];
    }
}
