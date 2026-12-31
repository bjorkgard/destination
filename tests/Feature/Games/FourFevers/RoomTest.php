<?php

use App\Actions\Rooms\RemoveSeat;
use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\DestinationGoteborg\Actions\CreateRoom as CreateOtherRoom;
use App\Games\FourFevers\Actions\AddBot;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\MatchState;
use App\Models\Game;
use App\Models\User;
use Illuminate\Support\Facades\Event;
use Illuminate\Testing\TestResponse;
use Illuminate\Validation\ValidationException;

/** Every address of a room, as what comes after its code. {seat} is a seat in it. */
const ROOM_ADDRESSES = [
    'the page' => ['GET', '', []],
    'the difficulty' => ['PATCH', '', ['difficulty' => 'heroic']],
    'joining' => ['POST', '/seats', ['name' => 'Eva']],
    'adding a bot' => ['POST', '/seats', ['bot' => 'easy']],
    'leaving' => ['DELETE', '/seats/{seat}', []],
    'starting' => ['POST', '/start', []],
];

/**
 * @return list<string> The names in a room, by seat.
 */
function namesIn(Game $room): array
{
    return $room->seats()->pluck('name', 'seat')->all();
}

/**
 * @return array<string, mixed> Everything that is stored about a room.
 */
function storedRoomOf(Game $room): array
{
    return [$room->fresh()->getAttributes(), $room->seats()->get()->makeVisible('guest_hash')->toArray()];
}

function expectRoomPage(TestResponse $response, string $status): void
{
    expect($response->inertiaPage()['component'])->toBe('four-fevers/pages/rooms/show')
        ->and($response->inertiaProps('status'))->toBe($status);
}

beforeEach(function () {
    // Send a request to an address of ROOM_ADDRESSES.
    $this->sendTo = fn (string $code, array $address, ?Game $room = null): TestResponse => $this->call(
        $address[0],
        "/games/four-fevers/rooms/{$code}".str_replace('{seat}', (string) ($room?->seats[0]->id ?? 1), $address[1]),
        $address[2],
        $this->prepareCookiesForRequest(),
    );
    $this->join = fn (Game $room, string $name): TestResponse => $this->playAsGuest($name)->post(route('four-fevers.rooms.seats.store', $room), ['name' => $name]);
    $this->pageOf = fn (Game $room, string $guest): TestResponse => $this->playAsGuest($guest)->get(route('four-fevers.rooms.show', $room));
});

it('creates a room with a code, the first difficulty and the host in it', function () {
    $this->playAsGuest('Anna')->get(route('four-fevers.rooms.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('four-fevers/pages/rooms/create')->has('suggestedName'));

    $response = $this->post(route('four-fevers.rooms.store'), ['name' => 'Anna'])->assertSessionHasNoErrors();

    $room = Game::query()->sole();
    $response->assertRedirect("/games/four-fevers/rooms/{$room->code}");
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
    [$host, $friend] = [User::factory()->betaTester()->create(['handle' => 'Åsa']), User::factory()->betaTester()->create(['handle' => 'Bosse'])];
    $this->actingAs($host)->post(route('four-fevers.rooms.store'))->assertSessionHasNoErrors();
    $room = Game::query()->sole();

    $this->actingAs($friend)->post(route('four-fevers.rooms.seats.store', $room), ['name' => 'Another name'])->assertSessionHasNoErrors();

    expect(namesIn($room))->toBe(['Åsa', 'Bosse'])
        ->and($room->seats()->pluck('user_id')->all())->toBe([$host->id, $friend->id])
        ->and($room->seats()->whereNotNull('guest_hash')->exists())->toBeFalse();
});

it('shows the lobby to those in it, and to others the same room with a free name', function () {
    $room = $this->createRoom(['Anna', 'Bo'], 1);
    $difficulties = [
        ['value' => 'introductory', 'epidemicCards' => 4],
        ['value' => 'standard', 'epidemicCards' => 5],
        ['value' => 'heroic', 'epidemicCards' => 6],
    ];

    $response = ($this->pageOf)($room, 'Bo')->assertOk();
    expectRoomPage($response, 'lobby');
    expect($response->inertiaProps())->toMatchArray([
        'code' => $room->code,
        'status' => 'lobby',
        'room' => [
            'id' => $room->id,
            'channel' => "games.{$room->id}",
            'version' => 3,
            'difficulty' => 'introductory',
            'seats' => [
                ['id' => $room->seats[0]->id, 'name' => 'Anna', 'botLevel' => null, 'isHost' => true, 'isYou' => false],
                ['id' => $room->seats[1]->id, 'name' => 'Bo', 'botLevel' => null, 'isHost' => false, 'isYou' => true],
                ['id' => $room->seats[2]->id, 'name' => $room->seats[2]->name, 'botLevel' => 'easy', 'isHost' => false, 'isYou' => false],
            ],
        ],
        'suggestedName' => null,
        'seatLimits' => ['min' => 2, 'max' => 4],
        'difficulties' => $difficulties,
    ]);

    $response = ($this->pageOf)($room, 'Cia')->assertOk();
    expectRoomPage($response, 'open');
    expect(array_column($response->inertiaProps('room.seats'), 'isYou'))->toBe([false, false, false]);
    $this->post(route('four-fevers.rooms.seats.store', $room), ['name' => $response->inertiaProps('suggestedName')])
        ->assertSessionHasNoErrors()
        ->assertRedirectToRoute('four-fevers.rooms.show', $room);
    expectRoomPage(($this->pageOf)($room, 'Cia'), 'lobby');
});

it('gives the same browser one seat, and refuses a name that is taken', function () {
    $room = $this->createRoom(['Anna', 'Bo']);

    $this->playAsGuest('Bo')->post(route('four-fevers.rooms.seats.store', $room), ['name' => 'Bosse'])->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $this->playAsGuest('Cia')->post(route('four-fevers.rooms.seats.store', $room), ['name' => 'aNNA'])
        ->assertSessionHasErrors(['name' => 'Someone in this room already has that name. Choose another.']);

    expect(namesIn($room))->toBe(['Anna', 'Bo'])
        ->and($room->refresh()->version)->toBe(2);
});

it('rejects a display name for the host and for someone who joins, and says why', function (?string $name, string $message) {
    $room = $this->createRoom(['Anna']);
    $this->playAsGuest('Bo');

    foreach ([route('four-fevers.rooms.store'), route('four-fevers.rooms.seats.store', $room)] as $address) {
        $this->post($address, ['name' => $name])->assertSessionHasErrors(['name' => $message]);
    }

    $this->assertDatabaseCount('games', 1);
    expect(namesIn($room))->toBe(['Anna']);
})->with([
    'nothing' => [null, 'Use 2 to 20 characters.'],
    '21 characters' => ['twenty one characters', 'Use 2 to 20 characters.'],
    'a sign' => ['<b>Bo</b>', 'Use only letters, digits, spaces and hyphens.'],
    'what the game calls its reader' => ['yOU', 'Choose another name.'],
]);

it('turns runs of spaces and hyphens into one before it checks a name', function () {
    $this->playAsGuest('Anna')->post(route('four-fevers.rooms.store'), ['name' => 'Åsa   --  Bo'])->assertSessionHasNoErrors();
    $room = Game::query()->sole();

    $this->playAsGuest('Cia')->post(route('four-fevers.rooms.seats.store', $room), ['name' => 'Cia    Dan'])->assertSessionHasNoErrors();

    expect(namesIn($room))->toBe(['Åsa - Bo', 'Cia Dan']);
});

it('has four seats', function () {
    $room = $this->createRoom(['Anna', 'Bo'], 1);
    $this->playAsGuest('Anna')->post(route('four-fevers.rooms.seats.store', $room), ['bot' => 'easy'])->assertSessionHasNoErrors();

    ($this->join)($room, 'Cia')->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $response = ($this->pageOf)($room, 'Cia')->assertOk();
    expectRoomPage($response, 'full');
    expect($response->inertiaProps('room'))->toBeNull();
    $this->playAsGuest('Anna')->post(route('four-fevers.rooms.seats.store', $room), ['bot' => 'easy'])->assertSessionHasErrors(['bot' => 'The room is full.']);

    expect($room->refresh()->seats)->toHaveCount(4)
        ->and($room->version)->toBe(4)
        ->and($room->seats->pluck('name')->unique())->toHaveCount(4)
        ->and($room->seats->pluck('bot_level')->all())->toBe([null, null, BotLevel::Easy, BotLevel::Easy]);
});

it('gives a seat to a bot of each level that the game has', function () {
    $room = $this->createRoom(['Anna']);

    foreach (['easy', 'normal'] as $level) {
        $this->playAsGuest('Anna')->post(route('four-fevers.rooms.seats.store', $room), ['bot' => $level])->assertSessionHasNoErrors();
    }

    expect($room->refresh()->seats->pluck('bot_level')->all())->toBe([null, BotLevel::Easy, BotLevel::Normal]);
});

it('refuses a level that the game has no bot for', function (BotLevel $level) {
    $room = $this->createRoom(['Anna']);

    $this->playAsGuest('Anna')->post(route('four-fevers.rooms.seats.store', $room), ['bot' => $level->value])->assertSessionHasErrors(['bot' => 'The selected bot is invalid.']);
    // The action refuses it too, whoever calls it.
    expect(fn () => app(AddBot::class)->handle($room, $level))->toThrow(ValidationException::class);

    expect($room->refresh()->seats)->toHaveCount(1);
})->with([BotLevel::Hard]);

it('lets everyone see a new difficulty at once, and starts the match with it', function () {
    $room = $this->createRoom(['Anna', 'Bo'], 1);
    Event::fake([GameChanged::class]);

    $this->playAsGuest('Anna')->patch(route('four-fevers.rooms.update', $room), ['difficulty' => 'heroic'])
        ->assertSessionHasNoErrors()
        ->assertRedirectToRoute('four-fevers.rooms.show', $room);
    expect($room->refresh())->state->toBe(['difficulty' => 'heroic'])->version->toBe(4)
        ->and(($this->pageOf)($room, 'Bo')->inertiaProps('room.difficulty'))->toBe('heroic');
    Event::assertDispatched(GameChanged::class, fn (GameChanged $event) => $event->version === 4);

    $this->playAsGuest('Anna')->post(route('four-fevers.rooms.start', $room))->assertSessionHasNoErrors()->assertRedirectToRoute('four-fevers.rooms.show', $room);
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

it('refuses a difficulty that the game does not have', function (?string $difficulty) {
    $room = $this->createRoom(['Anna']);

    $this->playAsGuest('Anna')->patch(route('four-fevers.rooms.update', $room), ['difficulty' => $difficulty])->assertSessionHasErrors('difficulty');

    expect($room->refresh())->state->toBe(['difficulty' => 'introductory'])->version->toBe(1);
})->with(['an unknown one' => 'impossible', 'none' => null]);

it('needs two seats to start, starts once, and changes nothing in the room after that', function () {
    $room = $this->createRoom(['Anna']);
    $this->playAsGuest('Anna');
    $this->post(route('four-fevers.rooms.start', $room))->assertSessionHasErrors(['seats' => 'You need 2 to 4 players to start.']);
    $this->post(route('four-fevers.rooms.seats.store', $room), ['bot' => 'easy']);
    $this->post(route('four-fevers.rooms.start', $room))->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $started = storedRoomOf($room);

    foreach (array_diff_key(ROOM_ADDRESSES, ['the page' => true]) as $address) {
        ($this->sendTo)($room->code, $address, $room)->assertRedirectToRoute('four-fevers.rooms.show', $room);
    }
    ($this->join)($room, 'Bo')->assertRedirectToRoute('four-fevers.rooms.show', $room);
    app(RemoveSeat::class)->handle($room, $room->refresh()->seats[1]);

    expect(storedRoomOf($room))->toBe($started);
    expectRoomPage(($this->pageOf)($room, 'Bo')->assertOk(), 'started');
    ($this->pageOf)($room, 'Anna')->assertRedirectToRoute('four-fevers.matches.show', $room);
});

it('starts with the seats that are left when someone was removed', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia'], 1);
    $address = route('four-fevers.rooms.seats.destroy', [$room, $room->seats[1]->id]);
    $this->playAsGuest('Anna');

    // The second press removes nobody else.
    $this->delete($address)->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $this->delete($address)->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $this->post(route('four-fevers.rooms.start', $room))->assertSessionHasNoErrors();

    expect($room->refresh()->seats->pluck('seat')->all())->toBe([0, 1, 2])
        ->and(namesIn($room))->toMatchArray([0 => 'Anna', 1 => 'Cia'])
        ->and(MatchState::of($room)->position->seats)->toHaveCount(3);
});

it('sends a person who leaves the lobby to the page for rooms, and makes the next person the host', function () {
    $room = $this->createRoom(['Anna', 'Bo']);

    $this->playAsGuest('Anna')->delete(route('four-fevers.rooms.seats.destroy', [$room, $room->seats[0]->id]))->assertRedirectToRoute('four-fevers.rooms.create');

    expect($room->refresh()->seats->map->only(['seat', 'name', 'is_host'])->all())->toBe([['seat' => 0, 'name' => 'Bo', 'is_host' => true]])
        ->and($room->state)->toBe(['difficulty' => 'introductory']);
});

it('closes a room after 2 hours without a change', function () {
    $this->freezeSecond();
    $room = $this->createRoom(['Anna']);
    $before = storedRoomOf($room);
    $this->travel(120)->minutes();
    expectRoomPage(($this->pageOf)($room, 'Anna'), 'lobby');

    $this->travel(1)->second();

    ($this->join)($room, 'Bo')->assertRedirectToRoute('four-fevers.rooms.show', $room);
    expectRoomPage(($this->pageOf)($room, 'Bo')->assertOk(), 'expired');
    expectRoomPage(($this->pageOf)($room, 'Anna')->assertOk(), 'expired');
    $this->patch(route('four-fevers.rooms.update', $room), ['difficulty' => 'heroic'])->assertRedirectToRoute('four-fevers.rooms.show', $room);
    $this->post(route('four-fevers.rooms.start', $room))->assertRedirectToRoute('four-fevers.rooms.show', $room);
    expect(storedRoomOf($room))->toBe($before);
});

it('returns 403 when anyone but the host adds a bot, removes others, sets the difficulty or starts', function (string $guest) {
    $room = $this->createRoom(['Anna', 'Bo'], 1);
    $before = storedRoomOf($room);
    $this->playAsGuest($guest);

    foreach (['the difficulty', 'adding a bot', 'leaving', 'starting'] as $name) {
        ($this->sendTo)($room->code, ROOM_ADDRESSES[$name], $room)->assertForbidden();
    }

    expect(storedRoomOf($room))->toBe($before);
})->with(['a person in the room' => 'Bo', 'a stranger' => 'Dan']);

it('finds a room by a code in small letters on every address', function () {
    $room = $this->createRoom(['Anna', 'Bo']);
    $code = strtolower($room->code);
    $this->playAsGuest('Anna');

    expectRoomPage($this->get("/games/four-fevers/rooms/{$code}")->assertOk(), 'lobby');
    $this->patch("/games/four-fevers/rooms/{$code}", ['difficulty' => 'standard'])->assertRedirect();
    $this->playAsGuest('Cia')->post("/games/four-fevers/rooms/{$code}/seats", ['name' => 'Cia'])->assertRedirect();
    $this->playAsGuest('Anna')->delete("/games/four-fevers/rooms/{$code}/seats/{$room->seats[1]->id}")->assertRedirect();
    $this->post("/games/four-fevers/rooms/{$code}/start")->assertRedirect();

    expect(namesIn($room))->toBe(['Anna', 'Cia'])
        ->and(MatchState::of($room->refresh())->position->difficulty)->toBe(Difficulty::Standard);
});

it('answers a wrong code with 404 and the page that says so', function (array $address) {
    $response = ($this->playAsGuest('Anna')->sendTo)('ABC234', $address)->assertNotFound();

    expectRoomPage($response, 'unknown');
    expect($response->inertiaProps('code'))->toBe('ABC234')
        ->and($response->inertiaProps('room'))->toBeNull();
})->with(array_map(fn (array $address) => [$address], ROOM_ADDRESSES));

it('does not know the code of a room of another game, and leaves that room as it was', function (array $address) {
    // Anna is the host there too, so nothing but the game of the room can refuse her.
    $other = app(CreateOtherRoom::class)->handle('Anna', $this->guestHash('Anna'), null);
    $before = storedRoomOf($other);
    $code = strtolower($other->code);

    $response = ($this->playAsGuest('Anna')->sendTo)($code, $address, $other)->assertNotFound();

    expectRoomPage($response, 'unknown');
    expect($response->inertiaProps('code'))->toBe($code)
        ->and($response->inertiaProps('room'))->toBeNull()
        ->and(storedRoomOf($other))->toBe($before);
})->with(array_map(fn (array $address) => [$address], ROOM_ADDRESSES));

it('answers 404 on every address to a guest and to a player without beta access while the game is in beta, also in their own seat', function (bool $isLoggedIn) {
    $lobby = $this->createRoom(['Anna', 'Bo']);
    $match = $this->startRoom(['Anna', 'Bo']);

    if ($isLoggedIn) {
        $player = User::factory()->create();
        $lobby->seats[0]->update(['user_id' => $player->id, 'guest_hash' => null]);
        $match->seats[0]->update(['user_id' => $player->id, 'guest_hash' => null]);
        $this->actingAs($player);
    } else {
        $this->withCookie('guest', hash('sha256', 'Anna'))->withCredentials();
    }

    $before = [storedRoomOf($lobby), storedRoomOf($match)];

    $this->get(route('four-fevers.rooms.create'))->assertNotFound();
    $this->post(route('four-fevers.rooms.store'), ['name' => 'Anna'])->assertNotFound();
    foreach (ROOM_ADDRESSES as $address) {
        ($this->sendTo)($lobby->code, $address, $lobby)->assertNotFound();
    }
    $this->assertHasNoMatch($match);

    expect([storedRoomOf($lobby), storedRoomOf($match)])->toBe($before);
    $this->assertDatabaseCount('games', 2);
})->with(['a guest' => false, 'a player without beta access' => true]);

it('lets a tester open a room and join one by its code, but knows no match for them without a seat', function () {
    $lobby = $this->createRoom(['Anna']);
    $match = $this->startRoom(['Anna', 'Bo']);
    $before = storedRoomOf($match);
    $this->actingAs(User::factory()->betaTester()->create(['handle' => 'Åsa']));

    $this->post(route('four-fevers.rooms.store'))->assertSessionHasNoErrors()->assertRedirect();
    expectRoomPage($this->get(route('four-fevers.rooms.show', $lobby))->assertOk(), 'open');
    $this->post(route('four-fevers.rooms.seats.store', $lobby))->assertSessionHasNoErrors();
    expect(namesIn($lobby))->toBe(['Anna', 'Åsa']);

    expectRoomPage($this->get(route('four-fevers.rooms.show', $match))->assertOk(), 'started');
    $this->assertHasNoMatch($match);
    expect(storedRoomOf($match))->toBe($before);
});

it('lets only a tester with a seat follow the room on its private channel, and refuses others with 403', function () {
    // The null broadcaster of the tests refuses nobody, and a broadcaster keeps its own channels.
    config([
        'broadcasting.default' => 'reverb',
        'broadcasting.connections.reverb.key' => 'key',
        'broadcasting.connections.reverb.secret' => 'secret',
        'broadcasting.connections.reverb.app_id' => 'app',
    ]);
    require base_path('routes/channels.php');
    [$tester, $player] = [User::factory()->betaTester()->create(), User::factory()->create()];
    $room = $this->createRoom(['Anna', 'Bo', 'Cia']);
    $room->seats[1]->update(['user_id' => $tester->id, 'guest_hash' => null]);
    $room->seats[2]->update(['user_id' => $player->id, 'guest_hash' => null]);
    $channel = GameChanged::channel($room->id, 'four-fevers')->name;
    $follow = fn (): TestResponse => $this->postJson('/broadcasting/auth', ['socket_id' => '1234.5678', 'channel_name' => $channel]);

    expect($channel)->toBe("private-games.{$room->id}");
    $follow()->assertForbidden();
    $this->actingAs($player);
    $follow()->assertForbidden();
    $this->actingAs(User::factory()->betaTester()->create());
    $follow()->assertForbidden();
    $this->actingAs($tester);
    $follow()->assertOk()->assertJsonStructure(['auth']);
    expect($this->get(route('four-fevers.rooms.show', $room))->inertiaProps('room.channel'))->toBe($channel);
});

describe('limits', function () {
    it('answers the 11th wrong code in a minute with 429 and the page that says so', function () {
        $this->freezeTime();
        $room = $this->createRoom(['Anna']);
        $this->playAsGuest('Bo');

        foreach (range(1, 10) as $ignored) {
            $this->get('/games/four-fevers/rooms/WRONG2')->assertNotFound();
        }

        expectRoomPage($this->get(route('four-fevers.rooms.show', $room))->assertTooManyRequests(), 'limited');
        $this->patch(route('four-fevers.rooms.update', $room), ['difficulty' => 'heroic'])->assertTooManyRequests();
        expectRoomPage(($this->pageOf)($room, 'Anna')->assertOk(), 'lobby');
    });

    it('returns 429 after 10 new rooms in an hour, not counting rejected names', function () {
        $this->freezeTime();
        $this->playAsGuest('Anna')->post(route('four-fevers.rooms.store'), ['name' => 'B'])->assertSessionHasErrors('name');

        foreach (range(1, 10) as $ignored) {
            $this->post(route('four-fevers.rooms.store'), ['name' => 'Anna'])->assertRedirect();
        }

        $this->post(route('four-fevers.rooms.store'), ['name' => 'Anna'])->assertTooManyRequests();
        $this->assertDatabaseCount('games', 10);
    });
});
