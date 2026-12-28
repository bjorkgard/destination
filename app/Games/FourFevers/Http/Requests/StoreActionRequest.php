<?php

namespace App\Games\FourFevers\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreActionRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request. PlayAction checks that the action is in the list, and that the
     * cards are those of the Forecast.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer'],
            'action' => ['required', 'integer'],
            'cards' => ['sometimes', 'list'],
            'cards.*' => ['string'],
        ];
    }
}
