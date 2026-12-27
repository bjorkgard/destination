<?php

namespace App\Games\DestinationGoteborg\Http\Requests;

use App\Concerns\DisplayNameValidationRules;
use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Bots\LevelBots;
use Illuminate\Auth\Access\Response;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class StoreRoomSeatRequest extends FormRequest
{
    use DisplayNameValidationRules;

    /**
     * Anyone with the code may take a seat. Only the host may give one to a bot.
     */
    public function authorize(): Response
    {
        return $this->filled('bot') ? Gate::inspect('host', $this->route('room')) : Response::allow();
    }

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
            'name' => $this->user() === null ? ['required_without:bot', ...$this->displayNameRules()] : ['exclude'],
            'bot' => ['nullable', 'prohibits:name', Rule::enum(BotLevel::class)->only(LevelBots::levels())],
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
