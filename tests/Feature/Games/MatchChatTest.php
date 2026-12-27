<?php

use App\Actions\Players\DeleteAccount;
use App\Enums\GameStatus;
use App\Events\ChatChanged;
use App\Events\ChatTyping;
use App\Http\Middleware\IdentifyGuest;
use App\Http\Resources\ChatResource;
use App\Models\ChatMessage;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Broadcasting\BroadcastException;
use Illuminate\Database\Events\TransactionBeginning;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\Fixtures\Games\BetaChatGame;
use Tests\Fixtures\Games\ChatGame;
use Tests\Fixtures\Games\CounterGame;
use Tests\Fixtures\Games\PublicCounterGame;

beforeEach(function () {
    config(['games.manifests' => [ChatGame::class, BetaChatGame::class, PublicCounterGame::class]]);
    $this->freezeSecond();
});

/**
 * A match where the guest Anna has the first seat, and the user or else the guest Bo the second.
 *
 * @param  array<string, mixed>  $attributes
 */
function chatMatch(?User $user = null, GameStatus $status = GameStatus::Playing, array $attributes = []): Game
{
    $game = CounterGame::createMatch($status, ['board_game_key' => ChatGame::KEY, ...$attributes]);
    $game->seats[0]->update(['guest_hash' => test()->guestHash('Anna')]);
    $game->seats[1]->update($user === null ? ['guest_hash' => test()->guestHash('Bo')] : ['user_id' => $user->id]);

    return $game;
}

function sendChat(Game $game, mixed $text = 'Hi', mixed $seat = 0): TestResponse
{
    return test()->postJson(route('matches.chat.store', $game), ['text' => $text, 'seat' => $seat]);
}

/**
 * Call the three routes of the chat.
 *
 * @return array<string, int> The status of each answer.
 */
function chatStatuses(string $id): array
{
    return [
        'index' => test()->getJson(route('matches.chat.index', $id))->status(),
        'store' => test()->postJson(route('matches.chat.store', $id), ['text' => 'Hi', 'seat' => 0])->status(),
        'typing' => test()->postJson(route('matches.chat.typing.store', $id))->status(),
    ];
}

const CHAT_OPEN = ['index' => 200, 'store' => 204, 'typing' => 204];
const CHAT_MISSING = ['index' => 404, 'store' => 404, 'typing' => 404];

it('lets a guest and a user in the same match read what the other wrote', function () {
    $user = User::factory()->create();
    $game = chatMatch($user);
    $this->actAsGuest('Anna')->getJson(route('matches.chat.index', $game))->assertOk()->assertExactJson([]);

    sendChat($game, 'Shall we go north?', 0)->assertNoContent();
    $this->actingAs($user);
    sendChat($game, 'Ja, gärna! 🎲', 1)->assertNoContent();

    [$first, $second] = ChatMessage::query()->orderBy('id')->pluck('id')->all();
    $messages = [['id' => $first, 'seat' => 0, 'text' => 'Shall we go north?'], ['id' => $second, 'seat' => 1, 'text' => 'Ja, gärna! 🎲']];
    $this->getJson(route('matches.chat.index', $game))->assertOk()->assertExactJson($messages);
    auth()->forgetGuards();
    $this->getJson(route('matches.chat.index', $game))->assertOk()->assertExactJson($messages);
});

it('answers 404 on every route when there is no chat for the person', function (Closure $arrange) {
    $id = $arrange->call($this);

    expect(chatStatuses($id))->toBe(CHAT_MISSING);
    $this->assertDatabaseEmpty('chat_messages');
})->with([
    'a stranger' => function () {
        $this->actAsGuest('Stranger');

        return chatMatch()->id;
    },
    'a user without a seat' => function () {
        $this->actingAs(User::factory()->create());

        return chatMatch()->id;
    },
    'a person who left' => function () {
        $this->actAsGuest('Anna');
        $game = chatMatch();
        $game->seats[0]->update(['left_at' => now()]);

        return $game->id;
    },
    'an unknown match' => function () {
        $this->actAsGuest('Anna');

        return (string) Str::uuid();
    },
    'no id' => fn () => 'nothing',
    'a lobby' => function () {
        $this->actAsGuest('Anna');

        return chatMatch(status: GameStatus::Lobby)->id;
    },
    'a match without other people' => function () {
        $this->actAsGuest('Anna');

        return chatMatch(attributes: ['code' => null])->id;
    },
    'a game without a chat' => function () {
        $this->actAsGuest('Anna');

        return chatMatch(attributes: ['board_game_key' => PublicCounterGame::KEY])->id;
    },
    'a beta game and a guest' => function () {
        $this->actAsGuest('Anna');

        return chatMatch(attributes: ['board_game_key' => BetaChatGame::KEY])->id;
    },
    'a beta game and a user without access' => function () {
        $this->actingAs($user = User::factory()->create());

        return chatMatch($user, attributes: ['board_game_key' => BetaChatGame::KEY])->id;
    },
]);

it('lets a user with beta access write in a match of a beta game', function () {
    $this->actingAs($tester = User::factory()->betaTester()->create());

    sendChat(chatMatch($tester, attributes: ['board_game_key' => BetaChatGame::KEY]), seat: 1)->assertNoContent();
});

it('sends a user without a handle to choose one, whatever the route', function () {
    $user = User::factory()->withoutHandle()->create();
    $game = chatMatch($user);
    $broadcasts = $this->recordBroadcasts();
    $this->actingAs($user);

    $this->getJson(route('matches.chat.index', $game))->assertRedirect(route('handle.create'));
    sendChat($game, seat: 1)->assertRedirect(route('handle.create'));
    $this->postJson(route('matches.chat.typing.store', $game))->assertRedirect(route('handle.create'));

    expect($broadcasts)->toHaveCount(0);
    $this->assertDatabaseEmpty('chat_messages');
});

it('answers an unknown match exactly as a match of others', function () {
    $this->actAsGuest('Stranger');

    expect($this->getJson(route('matches.chat.index', (string) Str::uuid()))->assertNotFound()->json('message'))
        ->toBe($this->getJson(route('matches.chat.index', chatMatch()))->assertNotFound()->json('message'));
});

it('stores a text of up to 300 characters, however many bytes they take', function () {
    $game = chatMatch();

    $this->actAsGuest('Anna');
    sendChat($game, str_repeat('å', 300))->assertNoContent();

    expect(ChatMessage::query()->sole()->text)->toBe(str_repeat('å', 300));
});

it('refuses a text that is too long, empty, more than one line or has control characters', function (mixed $text) {
    $game = chatMatch();
    Event::fake([ChatChanged::class]);

    $this->actAsGuest('Anna');
    sendChat($game, $text)->assertUnprocessable()->assertOnlyJsonValidationErrors('text');

    $this->assertDatabaseEmpty('chat_messages');
    Event::assertNotDispatched(ChatChanged::class);
})->with([
    '301 characters' => str_repeat('a', 301),
    'empty' => '',
    'spaces' => '   ',
    'Unicode spaces' => "\u{00A0}\u{2003}\u{3000}\u{200B}",
    'a line break' => "one\ntwo",
    'a carriage return' => "one\rtwo",
    'a Unicode line separator' => "one\u{2028}two",
    'a null byte' => "one\0two",
    'an escape character' => "one\u{001B}two",
    'a C1 control character' => "one\u{0085}two",
    'a list' => [['Hi']],
    'nothing' => null,
]);

it('refuses a text that is not UTF-8', function () {
    $game = chatMatch();

    $this->actAsGuest('Anna')
        ->post(route('matches.chat.store', $game), ['text' => "a\xFFb", 'seat' => 0], ['Accept' => 'application/json'])
        ->assertUnprocessable();

    $this->assertDatabaseEmpty('chat_messages');
});

it('refuses a message without the number of a seat', function (mixed $seat) {
    $game = chatMatch();

    $this->actAsGuest('Anna');
    sendChat($game, seat: $seat)->assertUnprocessable()->assertOnlyJsonValidationErrors('seat');
})->with([null, 'first']);

it('limits each person by the minute, whichever browser a user has, and not the others', function (string $route, int $limit) {
    $user = User::factory()->create();
    $game = chatMatch($user);
    $call = fn (int $seat): TestResponse => $route === 'matches.chat.index'
        ? $this->getJson(route($route, $game))
        : $this->postJson(route($route, $game), ['text' => 'Hi', 'seat' => $seat]);
    $this->actingAs($user)->actAsGuest('one browser');

    foreach (range(1, $limit) as $ignored) {
        $call(1)->assertSuccessful();
    }

    $this->actAsGuest('another browser');
    $call(1)->assertTooManyRequests();

    auth()->forgetGuards();
    $this->actAsGuest('Anna');
    $call(0)->assertSuccessful();
})->with([
    'messages' => ['matches.chat.store', 20],
    'typing' => ['matches.chat.typing.store', 30],
    'fetches' => ['matches.chat.index', 180],
]);

it('limits the messages of an address to ten times those of a person', function () {
    $game = chatMatch();

    foreach (range(0, 199) as $number) {
        $this->actAsGuest('Stranger '.intdiv($number, 20));
        sendChat($game)->assertNotFound();
    }

    $this->actAsGuest('Anna');
    sendChat($game)->assertTooManyRequests();
});

it('signals news and typing on the channel of the chat, without any content', function (string $key, string $prefix) {
    $this->actingAs($tester = User::factory()->betaTester()->create());
    $game = chatMatch($tester, attributes: ['board_game_key' => $key]);
    $broadcasts = $this->recordBroadcasts();

    sendChat($game, 'A secret', 1)->assertNoContent();
    $this->postJson(route('matches.chat.typing.store', $game))->assertNoContent();

    $channels = ["{$prefix}games.{$game->id}.chat"];
    expect($broadcasts->getArrayCopy())->toBe([
        ['channels' => $channels, 'event' => ChatChanged::class, 'payload' => []],
        ['channels' => $channels, 'event' => ChatTyping::class, 'payload' => []],
    ])->and(ChatResource::for($game))->toBe(['gameId' => $game->id, 'channel' => $channels[0]]);
})->with([
    'a public game' => [ChatGame::KEY, ''],
    'a beta game' => [BetaChatGame::KEY, 'private-'],
]);

it('sends the typing signal to everyone but the sender', function (array $headers, ?string $socket) {
    $game = chatMatch();
    Event::fake([ChatTyping::class]);

    $this->actAsGuest('Anna')->postJson(route('matches.chat.typing.store', $game), [], $headers)->assertNoContent();

    Event::assertDispatched(ChatTyping::class, fn (ChatTyping $event) => $event->socket === $socket);
})->with([
    'with a socket' => [['X-Socket-ID' => '1234.5678'], '1234.5678'],
    'without one' => [[], null],
]);

it('stores a message when Reverb is down, and reports it', function () {
    $game = chatMatch();
    Exceptions::fake();
    $server = stream_socket_server('tcp://127.0.0.1:0');
    [$host, $port] = explode(':', stream_socket_get_name($server, false));
    fclose($server);
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => 'app',
        'broadcasting.connections.reverb.options.host' => $host,
        'broadcasting.connections.reverb.options.port' => $port,
        'broadcasting.connections.reverb.options.scheme' => 'http',
        'broadcasting.connections.reverb.options.useTLS' => false,
    ]);

    $this->actAsGuest('Anna');
    sendChat($game)->assertNoContent();
    $this->postJson(route('matches.chat.typing.store', $game))->assertNoContent();

    $this->assertDatabaseCount('chat_messages', 1);
    Exceptions::assertReportedCount(2);
    Exceptions::assertReported(BroadcastException::class);
});

it('never changes the row of the match', function () {
    $game = chatMatch();
    $before = $game->fresh()->getRawOriginal();
    $this->travel(5)->minutes();

    $this->actAsGuest('Anna');
    expect(chatStatuses($game->id))->toBe(CHAT_OPEN)
        ->and($game->fresh()->getRawOriginal())->toBe($before);
});

it('gives the newest 100 messages, oldest first', function () {
    $game = chatMatch();
    $ids = ChatMessage::factory()->count(101)->create(['game_seat_id' => $game->seats[0]->id])->pluck('id');

    $messages = $this->actAsGuest('Anna')->getJson(route('matches.chat.index', $game))->assertOk()->json();

    expect(array_column($messages, 'id'))->toBe($ids->slice(1)->values()->all());
});

it('never gives a message of another match', function () {
    $own = chatMatch();
    $other = CounterGame::createMatch(GameStatus::Playing, ['board_game_key' => ChatGame::KEY]);
    $write = fn (Game $game, int $seat, string $text) => ChatMessage::factory()->create(['game_seat_id' => $game->seats[$seat]->id, 'text' => $text]);
    $texts = fn (): array => array_column($this->actAsGuest('Anna')->getJson(route('matches.chat.index', $own))->assertOk()->json(), 'text');

    $write($other, 0, 'theirs');
    $write($own, 0, 'ours');
    $write($other, 1, 'theirs');
    expect($texts())->toBe(['ours']);

    $write($own, 1, 'ours too');
    $write($other, 0, 'theirs');
    expect($texts())->toBe(['ours', 'ours too']);
});

it('stores and announces nothing when the seat is lost between the first check and the lock', function (Closure $change) {
    $user = User::factory()->create();
    $game = chatMatch($user);
    $broadcasts = $this->recordBroadcasts();
    $hasChanged = false;
    // The policy has let the request through by now, and nothing is locked yet.
    Event::listen(TransactionBeginning::class, function () use (&$hasChanged, $change, $game, $user) {
        if (! $hasChanged) {
            $hasChanged = true;
            $change($game, $user);
        }
    });

    $this->actingAs($user);
    sendChat($game, seat: 1)->assertNotFound();

    expect($hasChanged)->toBeTrue()->and($broadcasts)->toHaveCount(0);
    $this->assertDatabaseEmpty('chat_messages');
})->with([
    'the player leaves' => [fn (Game $game) => GameSeat::query()->whereKey($game->seats[1]->id)->update(['left_at' => now()])],
    'the account is deleted' => [fn (Game $game, User $user) => app(DeleteAccount::class)->handle($user)],
    'the match is deleted' => [fn (Game $game) => Game::query()->whereKey($game->id)->delete()],
    'the chat closes' => [fn (Game $game) => Game::query()->whereKey($game->id)->update(['status' => GameStatus::Finished, 'updated_at' => now()->subDays(2)])],
]);

it('announces a message only once it is stored for good', function () {
    $game = chatMatch();
    $broadcasts = $this->recordBroadcasts();
    $this->actAsGuest('Anna');

    DB::beginTransaction();
    sendChat($game)->assertNoContent();
    expect($broadcasts)->toHaveCount(0);
    DB::rollBack();

    expect($broadcasts)->toHaveCount(0);
    $this->assertDatabaseEmpty('chat_messages');

    DB::beginTransaction();
    sendChat($game)->assertNoContent();
    DB::commit();

    expect($broadcasts)->toHaveCount(1);
    $this->assertDatabaseCount('chat_messages', 1);
});

it('answers 409 and stores nothing for a seat that is not the sender\'s', function () {
    $game = chatMatch();
    $broadcasts = $this->recordBroadcasts();

    $this->actAsGuest('Anna');
    sendChat($game, seat: 1)->assertConflict();

    expect($broadcasts)->toHaveCount(0);
    $this->assertDatabaseEmpty('chat_messages');
});

it('answers 409 when a browser with two seats in the match writes as the other one', function () {
    $user = User::factory()->create();
    $game = chatMatch($user);

    $this->actAsGuest('Anna')->actingAs($user);
    sendChat($game, seat: 0)->assertConflict();
    auth()->forgetGuards();
    sendChat($game, seat: 1)->assertConflict();

    $this->assertDatabaseEmpty('chat_messages');
});

it('closes 24 hours after the match ends', function () {
    $game = chatMatch(status: GameStatus::Finished);
    $this->actAsGuest('Anna');
    request()->attributes->set(IdentifyGuest::class, $this->guestHash('Anna'));

    $this->travelTo($game->updated_at->addHours(24));
    expect(chatStatuses($game->id))->toBe(CHAT_OPEN)
        ->and(ChatResource::for($game))->not->toBeNull();

    $this->travel(1)->seconds();
    expect(chatStatuses($game->id))->toBe(CHAT_MISSING)
        ->and(ChatResource::for($game))->toBeNull();
});

it('gives the page no chat in a game without one', function () {
    request()->attributes->set(IdentifyGuest::class, $this->guestHash('Anna'));

    expect(ChatResource::for(chatMatch(attributes: ['board_game_key' => PublicCounterGame::KEY])))->toBeNull();
});
