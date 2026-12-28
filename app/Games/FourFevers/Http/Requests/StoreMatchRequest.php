<?php

namespace App\Games\FourFevers\Http\Requests;

use App\Enums\BotLevel;
use App\Games\FourFevers\Bots\LevelBots;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Rules;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMatchRequest extends FormRequest
{
    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'bots' => ['required', 'list', 'min:'.(Rules::MIN_SEATS - 1), 'max:'.(Rules::MAX_SEATS - 1)],
            'bots.*' => ['required', Rule::enum(BotLevel::class)->only(LevelBots::levels())],
            'difficulty' => ['required', Rule::enum(Difficulty::class)],
        ];
    }

    /**
     * @return list<BotLevel>
     */
    public function bots(): array
    {
        return array_map(BotLevel::from(...), array_values($this->validated('bots')));
    }

    public function difficulty(): Difficulty
    {
        return Difficulty::from($this->validated('difficulty'));
    }
}
