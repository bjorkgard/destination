<?php

namespace App\Http\Requests\Games;

use App\Concerns\DisplayNameValidationRules;
use Illuminate\Foundation\Http\FormRequest;

class StoreRoomRequest extends FormRequest
{
    use DisplayNameValidationRules;

    protected function prepareForValidation(): void
    {
        $this->collapseDisplayName();
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => ['required', ...$this->displayNameRules()],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->displayNameMessages();
    }
}
