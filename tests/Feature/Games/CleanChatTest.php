<?php

use App\Enums\GameStatus;
use App\Models\ChatMessage;
use App\Models\Game;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Tests\Fixtures\Games\ChatGame;
use Tests\Fixtures\Games\CounterGame;

beforeEach(function () {
    config(['games.manifests' => [ChatGame::class]]);
    $this->freezeSecond();
});

function matchWithMessage(GameStatus $status): Game
{
    $game = CounterGame::createMatch($status, ['board_game_key' => ChatGame::KEY]);
    ChatMessage::factory()->create(['game_seat_id' => $game->seats[0]->id]);

    return $game;
}

it('deletes the messages of a match 24 hours after it ended, and never those of a running one', function () {
    $finished = matchWithMessage(GameStatus::Finished);
    $playing = matchWithMessage(GameStatus::Playing);
    $this->travel(24)->hours();
    $this->artisan('chat:clean')->assertSuccessful();
    $this->assertDatabaseCount('chat_messages', 2);

    $this->travel(1)->seconds();
    $this->artisan('chat:clean')->assertSuccessful();

    expect(ChatMessage::query()->pluck('game_id')->all())->toBe([$playing->id]);
    $this->assertModelExists($finished);
});

it('leaves no messages behind when an abandoned match is deleted', function () {
    matchWithMessage(GameStatus::Playing);
    $this->travel(8)->days();

    $this->artisan('game:clean')->assertSuccessful();

    $this->assertDatabaseEmpty('chat_messages');
});

it('runs every minute', function () {
    $event = collect(app(Schedule::class)->events())->sole(fn (Event $event) => str_contains((string) $event->command, 'chat:clean'));

    expect($event->expression)->toBe('* * * * *');
});
