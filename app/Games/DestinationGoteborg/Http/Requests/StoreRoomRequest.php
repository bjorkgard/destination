<?php

namespace App\Games\DestinationGoteborg\Http\Requests;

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
     * Get the validation rules that apply to the request. A player who is logged in plays under the handle and gives no name.
     *
     * @return array<string, array<mixed>>
     */
    public function rules(): array
    {
        return [
            'name' => $this->user() === null ? ['required', ...$this->displayNameRules()] : ['exclude'],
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
