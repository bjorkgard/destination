<?php

namespace App\Games\FourFevers\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class UpdateForecastRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request. DraftForecast checks that the cards are those of the Forecast.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'version' => ['required', 'integer'],
            'cards' => ['required', 'list'],
            'cards.*' => ['string'],
        ];
    }
}
