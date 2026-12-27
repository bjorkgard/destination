<?php

namespace App\Console\Commands;

use App\Enums\GameStatus;
use App\Models\ChatMessage;
use App\Models\Game;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('chat:clean')]
#[Description('Delete the messages of matches whose chat has closed')]
class CleanChat extends Command
{
    public function handle(): int
    {
        // Read first: a subquery in the delete would lock rows of matches, every minute.
        $closed = Game::query()
            ->where('status', GameStatus::Finished)
            ->where('updated_at', '<', now()->subHours(Game::CHAT_HOURS))
            ->whereHas('chatMessages')
            ->pluck('id');

        ChatMessage::query()->whereIn('game_id', $closed)->delete();

        return self::SUCCESS;
    }
}
