<?php

namespace App\Http\Requests\Settings;

use App\Concerns\HandleValidationRules;
use Illuminate\Foundation\Http\FormRequest;

class AvatarUpdateRequest extends FormRequest
{
    use HandleValidationRules;

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, array<mixed>>
     */
    public function rules(): array
    {
        return [
            'avatar' => $this->avatarRules($this->user()),
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->avatarMessages();
    }
}
