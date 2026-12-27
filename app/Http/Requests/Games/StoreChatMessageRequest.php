<?php

namespace App\Http\Requests\Games;

use App\Models\ChatMessage;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class StoreChatMessageRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request. TrimStrings has made a text of only Unicode spaces empty.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            // One line without control characters. Text that is not UTF-8 does not match either.
            'text' => ['bail', 'required', 'string', 'max:'.ChatMessage::MAX_LENGTH, 'regex:/^[^\p{Cc}\x{2028}\x{2029}]+$/Du'],
            'seat' => ['required', 'integer'],
        ];
    }
}
