<?php

use App\Actions\Rooms\RemoveSeat;
use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\FourFevers\Actions\AddBot;
use App\Games\FourFevers\Actions\CreateRoom;
use App\Games\FourFevers\Actions\JoinRoom;
use App\Games\FourFevers\Actions\SetDifficulty;
use App\Games\FourFevers\Actions\StartRoom;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\Event;
use Illuminate\Validation\ValidationException;

/**
 * @return list<string> The names in a room, by seat.
 */
function namesIn(Game $room): array
{
    return $room->seats()->pluck('name', 'seat')->all();
}

it('creates a room with a code, the first difficulty and the host in it', function () {
    $room = $this->createRoom(['Anna'])->refresh();

    expect($room)
        ->board_game_key->toBe('four-fevers')
        ->board_game_version->toBeNull()
        ->status->toBe(GameStatus::Lobby)
        ->code->toMatch('/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/')
        ->state->toBe(['difficulty' => 'introductory'])
        ->seed->toBeNull()
        ->version->toBe(1)
        ->and($room->seats->map->only(['seat', 'name', 'is_host', 'guest_hash'])->all())->toBe([
            ['seat' => 0, 'name' => 'Anna', 'is_host' => true, 'guest_hash' => $this->guestHash('Anna')],
        ]);
});

it('seats a player who is logged in under the handle', function () {
    [$host, $friend] = [User::factory()->create(['handle' => 'Åsa']), User::factory()->create(['handle' => 'Bosse'])];
    $room = app(CreateRoom::class)->handle(null, 'hash', $host);

    app(JoinRoom::class)->handle($room, 'Another name', 'other hash', $friend);

    expect(namesIn($room))->toBe(['Åsa', 'Bosse'])
        ->and($room->seats()->pluck('user_id')->all())->toBe([$host->id, $friend->id])
        ->and($room->seats()->whereNotNull('guest_hash')->exists())->toBeFalse();
});

it('gives the same browser one seat, and refuses a name that is taken', function () {
    $room = $this->createRoom(['Anna', 'Bo']);
    $join = fn (string $name, string $guest) => app(JoinRoom::class)->handle($room, $name, $this->guestHash($guest), null);

    $join('Bosse', 'Bo');
    expect(fn () => $join('aNNA', 'Cia'))->toThrow(ValidationException::class, 'Someone in this room already has that name. Choose another.');

    expect(namesIn($room))->toBe(['Anna', 'Bo'])
        ->and($room->refresh()->version)->toBe(2);
});

it('has four seats', function () {
    $room = $this->createRoom(['Anna', 'Bo'], 2);

    app(JoinRoom::class)->handle($room, 'Cia', $this->guestHash('Cia'), null);
    expect(fn () => app(AddBot::class)->handle($room, BotLevel::Easy))->toThrow(ValidationException::class, 'The room is full.');

    expect($room->refresh()->seats)->toHaveCount(4)
        ->and($room->version)->toBe(4)
        ->and($room->seats->pluck('name')->unique())->toHaveCount(4)
        ->and($room->seats->pluck('bot_level')->all())->toBe([null, null, BotLevel::Easy, BotLevel::Easy]);
});

it('refuses a level that the game has no bot for', function (BotLevel $level) {
    $room = $this->createRoom(['Anna']);

    expect(fn () => app(AddBot::class)->handle($room, $level))->toThrow(ValidationException::class);

    expect($room->refresh()->seats)->toHaveCount(1);
})->with([BotLevel::Normal, BotLevel::Hard]);

it('lets everyone see a new difficulty at once, and starts the match with it', function () {
    $room = $this->createRoom(['Anna', 'Bo'], 1);
    Event::fake([GameChanged::class]);

    app(SetDifficulty::class)->handle($room, Difficulty::Heroic);
    expect($room->refresh())->state->toBe(['difficulty' => 'heroic'])->version->toBe(4);
    Event::assertDispatched(GameChanged::class, fn (GameChanged $event) => $event->version === 4);

    app(StartRoom::class)->handle($room);
    $match = MatchState::of($room->refresh());
    expect($match->position->difficulty)->toBe(Difficulty::Heroic)
        ->and($match->position->seats)->toHaveCount(3)
        ->and($room)
        ->status->toBe(GameStatus::Playing)
        ->version->toBe(5)
        ->board_game_version->not->toBeNull()
        ->seed->toMatch('/^[0-9a-f]{64}$/')
        ->and($room->events()->orderBy('sequence')->pluck('type')->all())->toBe(['game_started']);
});

it('needs two seats to start, starts once, and changes nothing in the room after that', function () {
    $room = $this->createRoom(['Anna']);
    expect(fn () => app(StartRoom::class)->handle($room))->toThrow(ValidationException::class, 'You need 2 to 4 players to start.');
    app(AddBot::class)->handle($room, BotLevel::Easy);
    app(StartRoom::class)->handle($room);
    $started = $room->refresh()->getAttributes();

    app(StartRoom::class)->handle($room);
    app(SetDifficulty::class)->handle($room, Difficulty::Heroic);
    app(JoinRoom::class)->handle($room, 'Bo', $this->guestHash('Bo'), null);
    app(AddBot::class)->handle($room, BotLevel::Easy);
    app(RemoveSeat::class)->handle($room, $room->seats[1]);

    expect($room->refresh()->getAttributes())->toBe($started)
        ->and($room->seats)->toHaveCount(2);
});

it('starts with the seats that are left when someone was removed', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia'], 1);
    app(RemoveSeat::class)->handle($room, $room->seats[1]);

    app(StartRoom::class)->handle($room);

    expect($room->refresh()->seats->pluck('seat')->all())->toBe([0, 1, 2])
        ->and(namesIn($room))->toMatchArray([0 => 'Anna', 1 => 'Cia'])
        ->and(MatchState::of($room)->position->seats)->toHaveCount(3);
});
