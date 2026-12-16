<?php

namespace App\Http\Requests\Settings;

use App\Concerns\HandleValidationRules;
use Closure;
use Illuminate\Foundation\Http\FormRequest;

class HandleUpdateRequest extends FormRequest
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
            'handle' => [$this->rejectEarlyChange(...), ...$this->handleRules($this->user())],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return $this->handleMessages();
    }

    private function rejectEarlyChange(string $attribute, mixed $handle, Closure $fail): void
    {
        $from = $this->user()->handleChangeableFrom();

        if ($from !== null) {
            $fail(__('You can change your handle again on :date.', ['date' => $from->translatedFormat('j F Y')]));
        }
    }
}
