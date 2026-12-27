<?php

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Rules;
use App\Http\Middleware\HandleLocale;
use App\Models\Game;
use App\Models\User;
use Illuminate\Testing\TestResponse;

dataset('visitor languages', [
    'Swedish by browser' => ['sv', null, null, 'sv'],
    'English by browser' => ['en', null, null, 'en'],
    'Swedish by cookie' => ['en', 'sv', null, 'sv'],
    'English by cookie' => ['sv', 'en', null, 'en'],
    'Swedish by account' => ['en', 'en', 'sv', 'sv'],
    'English by account' => ['sv', 'sv', 'en', 'en'],
]);

/**
 * @return list<array<string, mixed>> Who sits where in a room, as stored.
 */
function seatsOf(Game $room): array
{
    return $room->seats()->get(['seat', 'name', 'is_host'])->map->only(['seat', 'name', 'is_host'])->all();
}

/**
 * Visit a wrong code as someone with these languages, while the app still has the other language.
 */
function visitWrongCode(string $browser, ?string $cookie, ?string $account, string $locale): TestResponse
{
    if ($account !== null) {
        test()->actingAs(User::factory()->create(['locale' => $account]));
    }

    app()->setLocale($locale === 'sv' ? 'en' : 'sv');

    return test()->withHeader('Accept-Language', $browser)
        ->withCookies($cookie === null ? [] : [HandleLocale::COOKIE => $cookie])
        ->get('/games/destination-goteborg/rooms/WRONG2');
}

function assertRoomLanguage(TestResponse $response, string $locale): void
{
    $response->assertSee('<html lang="'.$locale.'"', false);
    expect($response->inertiaProps('locale'))->toBe($locale)
        ->and($response->inertiaProps('translations.locale'))->toBe($locale);
}

function assertRoomStatus(TestResponse $response, string $status): void
{
    expect($response->inertiaPage()['component'])->toBe('destination-goteborg/pages/rooms/show')
        ->and($response->inertiaProps('status'))->toBe($status);
}

it('gives a browser a secret token for 90 days and stores only its hash', function () {
    $this->freezeTime();
    $this->defaultCookies = [];

    $response = $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Anna'])->assertSessionHasNoErrors();

    $cookie = $response->getCookie('guest');
    $sent = $response->getCookie('guest', decrypt: false);
    expect($cookie->getValue())->toMatch('/^[0-9a-f]{64}$/')
        ->and($sent->getValue())->not->toContain($cookie->getValue())
        ->and($sent->isHttpOnly())->toBeTrue()
        ->and($sent->getSameSite())->toBe('lax')
        ->and($sent->getExpiresTime())->toBe(now()->addDays(90)->getTimestamp())
        ->and(Game::query()->sole()->seats[0]->guest_hash)->toBe(hash('sha256', $cookie->getValue()));
});

it('renews the token of a returning browser without changing it', function () {
    $this->freezeTime();

    $response = $this->actAsGuest('Anna')->get(route('destination-goteborg.rooms.create'))->assertOk();

    expect($response->getCookie('guest'))
        ->getValue()->toBe($this->guestToken('Anna'))
        ->getExpiresTime()->toBe(now()->addDays(90)->getTimestamp());
});

it('replaces a token that is not one of its own', function () {
    $response = $this->withCookie('guest', 'guessed')->get(route('destination-goteborg.rooms.create'))->assertOk();

    expect($response->getCookie('guest')->getValue())->toMatch('/^[0-9a-f]{64}$/');
});

it('seats a person who is logged in under the handle, never the name of the account', function () {
    $room = $this->createRoom(['Anna']);

    $this->actingAs(User::factory()->create(['name' => 'Account name', 'handle' => 'Bosse']));
    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room)), 'lobby');
    $this->actAsGuest('Bo')->post(route('destination-goteborg.rooms.seats.store', $room))->assertSessionHasNoErrors();

    expect($room->refresh()->seats->pluck('name')->all())->toBe(['Anna', 'Bosse']);
});

it('creates a room with a code and the host in it', function () {
    $this->get(route('destination-goteborg.rooms.create'))->assertOk();

    $response = $this->actAsGuest('Anna')->post(route('destination-goteborg.rooms.store'), ['name' => 'Anna']);

    $room = Game::query()->sole();
    $response->assertRedirect("/games/destination-goteborg/rooms/{$room->code}");
    expect($room)
        ->code->toMatch('/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/')
        ->state->toBeNull()
        ->seed->toBeNull()
        ->and(seatsOf($room))->toBe([['seat' => 0, 'name' => 'Anna', 'is_host' => true]]);
});

it('shows the lobby to those in it and a form with a free name to others', function () {
    $room = $this->createRoom(['Anna', 'Bo'], ['easy']);
    $bot = $room->seats[1];

    $response = $this->actAsGuest('Bo')->get(route('destination-goteborg.rooms.show', $room))->assertOk();

    assertRoomStatus($response, 'lobby');
    expect($response->inertiaProps('code'))->toBe($room->code)
        ->and($response->inertiaProps('room'))->toBe([
            'id' => $room->id,
            'channel' => "games.{$room->id}",
            'version' => 3,
            'seats' => [
                ['id' => $room->seats[0]->id, 'name' => 'Anna', 'botLevel' => null, 'isHost' => true, 'isYou' => false],
                ['id' => $bot->id, 'name' => $bot->name, 'botLevel' => 'easy', 'isHost' => false, 'isYou' => false],
                ['id' => $room->seats[2]->id, 'name' => 'Bo', 'botLevel' => null, 'isHost' => false, 'isYou' => true],
            ],
        ]);

    $response = $this->actAsGuest('Cia')->get(route('destination-goteborg.rooms.show', $room))->assertOk();

    assertRoomStatus($response, 'open');
    expect(array_column($response->inertiaProps('room.seats'), 'isYou'))->toBe([false, false, false]);
    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['name' => $response->inertiaProps('suggestedName')])
        ->assertSessionHasNoErrors();
    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room)), 'lobby');
});

it('gives the same browser one seat however often it joins', function () {
    $room = $this->createRoom(['Anna', 'Bo']);

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['name' => 'Bo'])->assertSessionHasNoErrors()->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['name' => 'Bosse'])->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    expect($room->refresh())
        ->version->toBe(2)
        ->and($room->seats->pluck('name')->all())->toBe(['Anna', 'Bo']);
});

it('tells a visitor that the room is full and adds nobody', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia'], ['easy', 'normal']);

    $this->joinRoom($room, 'Dan')->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    $response = $this->get(route('destination-goteborg.rooms.show', $room))->assertOk();

    assertRoomStatus($response, 'full');
    expect($response->inertiaProps('room'))->toBeNull()
        ->and($room->refresh()->seats)->toHaveCount(5);
    assertRoomStatus($this->actAsGuest('Cia')->get(route('destination-goteborg.rooms.show', $room)), 'lobby');
});

it('tells a visitor that the game has started and sends those in it to the game', function () {
    $room = $this->startRoom(['Anna', 'Bo']);

    $this->joinRoom($room, 'Dan')->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room))->assertOk(), 'started');
    expect($room->refresh()->seats)->toHaveCount(2);
    $this->actAsGuest('Bo')->get(route('destination-goteborg.rooms.show', $room))->assertRedirectToRoute('destination-goteborg.matches.show', $room);
});

it('closes a room after 2 hours without a change', function () {
    $this->freezeSecond();
    $room = $this->createRoom(['Anna']);
    $this->travel(119)->minutes();
    $this->joinRoom($room, 'Bo');
    $this->travel(120)->minutes();
    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room)), 'lobby');

    $this->travel(1)->second();

    $this->joinRoom($room, 'Cia')->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room))->assertOk(), 'expired');
    $this->actAsGuest('Anna');
    assertRoomStatus($this->get(route('destination-goteborg.rooms.show', $room))->assertOk(), 'expired');
    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'easy'])->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    $this->post(route('destination-goteborg.rooms.start', $room))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    expect($room->refresh())
        ->state->toBeNull()
        ->and($room->seats)->toHaveCount(2);
});

it('returns 404 and says that no room has the code', function (string $method, string $path) {
    $response = $this->call($method, "/games/destination-goteborg/rooms/{$path}")->assertNotFound();

    assertRoomStatus($response, 'unknown');
    expect($response->inertiaProps('code'))->toBe('ABC234')
        ->and($response->inertiaProps('room'))->toBeNull();
})->with([
    'the page' => ['GET', 'ABC234'],
    'joining' => ['POST', 'ABC234/seats'],
    'leaving' => ['DELETE', 'ABC234/seats/1'],
    'starting' => ['POST', 'ABC234/start'],
]);

it('says that no room has the code in the language of the visitor', function (string $browser, ?string $cookie, ?string $account, string $locale) {
    $response = visitWrongCode($browser, $cookie, $account, $locale)->assertNotFound();

    assertRoomStatus($response, 'unknown');
    assertRoomLanguage($response, $locale);
})->with('visitor languages');

it('returns 403 when anyone but the host adds a bot, removes others or starts', function (string $guest) {
    $room = $this->createRoom(['Anna', 'Bo'], ['easy']);
    $before = seatsOf($room);
    $this->actAsGuest($guest);

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'easy'])->assertForbidden();
    $this->post(route('destination-goteborg.rooms.start', $room))->assertForbidden();
    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[0]->id]))->assertForbidden();
    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[1]->id]))->assertForbidden();

    expect($room->refresh())
        ->version->toBe(3)
        ->state->toBeNull()
        ->and(seatsOf($room))->toBe($before);
})->with(['a person in the room' => 'Bo', 'a person outside it' => 'Dan']);

it('lets the host add bots with free names and remove anyone', function () {
    $room = $this->createRoom(['Anna', 'Bo'], ['easy', 'normal']);
    expect($room->seats->pluck('name')->unique())->toHaveCount(4);
    $this->actAsGuest('Anna');

    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[1]->id]))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[3]->id]))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    expect(seatsOf($room))->toBe([
        ['seat' => 0, 'name' => 'Anna', 'is_host' => true],
        ['seat' => 1, 'name' => $room->seats[2]->name, 'is_host' => false],
    ]);
    assertRoomStatus($this->actAsGuest('Bo')->get(route('destination-goteborg.rooms.show', $room)), 'open');
});

it('removes nobody else when the host presses remove twice', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia']);
    $bo = $room->seats[1]->id;
    $this->actAsGuest('Anna');

    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $bo]));
    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $bo]))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    expect($room->refresh())
        ->version->toBe(4)
        ->and($room->seats->pluck('name')->all())->toBe(['Anna', 'Cia']);
});

it('does not remove a seat of another room', function () {
    $other = $this->createRoom(['Dan', 'Eva']);
    $room = $this->createRoom(['Anna']);

    $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $other->seats[1]->id]))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    expect($other->refresh()->seats)->toHaveCount(2);
});

it('refuses a sixth seat and an unknown level for a bot', function () {
    $room = $this->createRoom(['Anna'], ['easy']);

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'impossible'])->assertSessionHasErrors('bot');
    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'hard'])->assertSessionHasErrors('bot');
    expect($room->refresh()->seats)->toHaveCount(2);
    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'easy', 'name' => 'Bo'])->assertSessionHasErrors('bot');

    foreach (range(1, 3) as $ignored) {
        $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'normal'])->assertSessionHasNoErrors();
    }

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'normal'])->assertSessionHasErrors(['bot' => 'The room is full.']);
    expect($room->refresh()->seats)->toHaveCount(5);
});

it('makes the person who has waited longest the host when the host leaves', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia'], ['easy']);
    $bot = $room->seats[1]->name;

    $this->actAsGuest('Anna')
        ->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[0]->id]))
        ->assertRedirectToRoute('destination-goteborg.rooms.create');

    expect(seatsOf($room))->toBe([
        ['seat' => 0, 'name' => $bot, 'is_host' => false],
        ['seat' => 1, 'name' => 'Bo', 'is_host' => true],
        ['seat' => 2, 'name' => 'Cia', 'is_host' => false],
    ]);
    $this->actAsGuest('Bo')->post(route('destination-goteborg.rooms.start', $room))->assertSessionHasNoErrors();
    expect(MatchState::of($room->refresh()))->not->toBeNull();
});

it('deletes the room when the last person leaves', function () {
    $room = $this->createRoom(['Anna', 'Bo'], ['easy']);

    $this->actAsGuest('Anna')->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[0]->id]));
    $this->actAsGuest('Bo')->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[2]->id]))->assertRedirectToRoute('destination-goteborg.rooms.create');

    $this->assertDatabaseEmpty('games');
    $this->assertDatabaseEmpty('game_seats');
});

it('sends a person who leaves a lobby to the page for rooms, and one whose room started to the room', function () {
    $room = $this->createRoom(['Anna', 'Bo', 'Cia']);
    $this->actAsGuest('Cia')->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[2]->id]))->assertRedirectToRoute('destination-goteborg.rooms.create');
    $this->actAsGuest('Anna')->post(route('destination-goteborg.rooms.start', $room))->assertSessionHasNoErrors();

    $this->actAsGuest('Bo')->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $room->seats[1]->id]))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);

    expect($room->refresh()->seats->pluck('name')->all())->toBe(['Anna', 'Bo']);
});

it('needs two seats to start and starts once', function () {
    $room = $this->createRoom(['Anna']);
    $this->post(route('destination-goteborg.rooms.start', $room))->assertSessionHasErrors(['seats' => 'You need 2 to 5 players to start.']);
    expect(MatchState::of($room->refresh()))->toBeNull();
    $this->joinRoom($room, 'Bo');
    $this->actAsGuest('Anna');

    $this->post(route('destination-goteborg.rooms.start', $room))->assertRedirectToRoute('destination-goteborg.rooms.show', $room);
    $seed = $room->refresh()->seed;
    $this->post(route('destination-goteborg.rooms.start', $room))->assertRedirect();

    expect($room->refresh())
        ->version->toBe(3)
        ->seed->toBe($seed)->toMatch('/^[0-9a-f]{64}$/');
});

it('changes no seat through the room once the game has started', function () {
    $room = $this->startRoom(['Anna', 'Bo'], ['easy']);

    foreach ($room->seats as $seat) {
        $this->delete(route('destination-goteborg.rooms.seats.destroy', [$room, $seat->id]))->assertRedirect();
    }

    $this->post(route('destination-goteborg.rooms.seats.store', $room), ['bot' => 'easy'])->assertRedirect();

    expect($room->refresh())
        ->version->toBe(4)
        ->and($room->seats)->toHaveCount(3);
});

it('accepts a display name', function (string $name) {
    $this->post(route('destination-goteborg.rooms.store'), ['name' => $name])->assertSessionHasNoErrors();

    expect(Game::query()->sole()->seats[0]->name)->toBe($name);
})->with(['Bo', 'Åsa-Märta 2', 'Zoë Ñandú', 'Nazim', 'Youssef', 'twenty characters ok']);

it('turns runs of spaces and hyphens into one before it checks a name', function () {
    $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Åsa   --  Bo'])->assertSessionHasNoErrors();

    expect(Game::query()->sole()->seats[0]->name)->toBe('Åsa - Bo');
});

it('rejects a display name and says why', function (?string $name, string $message) {
    $this->post(route('destination-goteborg.rooms.store'), ['name' => $name])->assertSessionHasErrors(['name' => $message]);

    $this->assertDatabaseEmpty('games');
})->with([
    'nothing' => [null, 'Use 2 to 20 characters.'],
    'one character' => ['B', 'Use 2 to 20 characters.'],
    '21 characters' => ['twenty one characters', 'Use 2 to 20 characters.'],
    'a sign' => ['<b>Bo</b>', 'Use only letters, digits, spaces and hyphens.'],
    'a line break' => ["Bo\nBo", 'Use only letters, digits, spaces and hyphens.'],
    'letters of another script' => ['Мария', 'Use only letters, digits, spaces and hyphens.'],
    'an invisible letter' => ["Bo\u{200B}b", 'Use only letters, digits, spaces and hyphens.'],
    'a look-alike letter' => ["Bo\u{0430}", 'Use only letters, digits, spaces and hyphens.'],
    'a blocked word' => ['hitler', 'Choose another name.'],
    'a blocked word in disguise' => ['x H-i t-L er', 'Choose another name.'],
    'what the game calls its reader' => ['yOU', 'Choose another name.'],
    'the same in disguise' => ['Y-ou', 'Choose another name.'],
]);

it('rejects "You", and "Du" in Swedish, as the name of someone who joins', function (string $name) {
    $room = $this->createRoom(['Anna']);

    $this->joinRoom($room, $name)->assertSessionHasErrors(['name' => 'Choose another name.']);

    expect($room->refresh()->seats)->toHaveCount(1);
})->with(['You', 'Du']);

it('rejects a name that is taken in the room, whatever its case', function () {
    $room = $this->createRoom(['Åsa'], ['easy']);

    foreach (['åSA', strtoupper($room->seats[1]->name)] as $name) {
        $this->actAsGuest('Bo')
            ->post(route('destination-goteborg.rooms.seats.store', $room), ['name' => $name])
            ->assertSessionHasErrors(['name' => 'Someone in this room already has that name. Choose another.']);
    }

    expect($room->refresh()->seats)->toHaveCount(2);
});

it('finds a room by a code in small letters on every room address', function () {
    $room = $this->createRoom(['Anna', 'Bo']);
    $code = strtolower($room->code);

    assertRoomStatus($this->actAsGuest('Anna')->get("/games/destination-goteborg/rooms/{$code}")->assertOk(), 'lobby');
    $this->actAsGuest('Cia')->post("/games/destination-goteborg/rooms/{$code}/seats", ['name' => 'Cia'])->assertRedirect();
    $this->actAsGuest('Anna')->delete("/games/destination-goteborg/rooms/{$code}/seats/{$room->seats[1]->id}")->assertRedirect();
    $this->actAsGuest('Anna')->post("/games/destination-goteborg/rooms/{$code}/start")->assertRedirect();

    expect($room->refresh()->seats->pluck('name')->all())->toBe(['Anna', 'Cia'])
        ->and($room->status)->not->toBe(GameStatus::Lobby);
});

it('sends the seat limits of the rules to the room page', function () {
    $room = $this->createRoom(['Anna']);

    $response = $this->actAsGuest('Anna')->get(route('destination-goteborg.rooms.show', $room));

    expect($response->inertiaProps('seatLimits'))->toBe(['min' => Rules::MIN_SEATS, 'max' => Rules::MAX_SEATS]);
    expect($this->actAsGuest('Bo')->get('/games/destination-goteborg/rooms/ABC234')->inertiaProps('seatLimits'))
        ->toBe(['min' => Rules::MIN_SEATS, 'max' => Rules::MAX_SEATS]);
});

describe('limits', function () {
    it('returns 429 after 10 wrong codes in a minute, not after right ones', function () {
        $this->freezeTime();
        $room = $this->createRoom(['Anna']);

        foreach (range(1, 11) as $ignored) {
            $this->get(route('destination-goteborg.rooms.show', $room))->assertOk();
        }

        foreach (range(1, 10) as $ignored) {
            $this->get('/games/destination-goteborg/rooms/WRONG2')->assertNotFound();
        }

        $this->get('/games/destination-goteborg/rooms/WRONG2')->assertTooManyRequests();
        $this->get(route('destination-goteborg.rooms.show', $room))->assertTooManyRequests();
        $this->actAsGuest('Bo')->get(route('destination-goteborg.rooms.show', $room))->assertOk();
        $this->travel(61)->seconds();
        $this->actAsGuest('Anna')->get(route('destination-goteborg.rooms.show', $room))->assertOk();
    });

    it('answers a limited visit to a room with the room page, and a request for JSON as usual', function () {
        $this->freezeTime();

        foreach (range(1, 10) as $ignored) {
            $this->get('/games/destination-goteborg/rooms/WRONG2')->assertNotFound();
        }

        $response = $this->get('/games/destination-goteborg/rooms/WRONG2')->assertTooManyRequests();
        assertRoomStatus($response, 'limited');
        expect($response->inertiaProps('code'))->toBe('WRONG2');

        $inertia = $this->get('/games/destination-goteborg/rooms/WRONG2', ['X-Inertia' => 'true', 'X-Inertia-Version' => inertia()->getVersion()]);
        $inertia->assertTooManyRequests()->assertHeader('X-Inertia', 'true');
        expect($inertia->json('props.status'))->toBe('limited');

        $this->getJson('/games/destination-goteborg/rooms/WRONG2')->assertTooManyRequests()->assertJsonMissingPath('component');
        $this->post(route('destination-goteborg.rooms.seats.store', 'WRONG2'), ['name' => 'Bo'])->assertTooManyRequests();
    });

    it('answers a limited visit to a room in the language of the visitor', function (string $browser, ?string $cookie, ?string $account, string $locale) {
        $this->freezeTime();

        foreach (range(1, 10) as $ignored) {
            $this->get('/games/destination-goteborg/rooms/WRONG2')->assertNotFound();
        }

        $response = visitWrongCode($browser, $cookie, $account, $locale)->assertTooManyRequests();

        assertRoomStatus($response, 'limited');
        assertRoomLanguage($response, $locale);
    })->with('visitor languages');

    it('returns 429 after 50 wrong codes in a minute from one network', function () {
        $this->freezeTime();

        foreach (range(1, 50) as $number) {
            $this->actAsGuest("Guest {$number}")->get('/games/destination-goteborg/rooms/WRONG2')->assertNotFound();
        }

        $this->actAsGuest('Anna')->get('/games/destination-goteborg/rooms/WRONG2')->assertTooManyRequests();
    });

    it('returns 429 after 10 new rooms in an hour, not counting rejected names', function () {
        $this->freezeTime();

        foreach (range(1, 10) as $ignored) {
            $this->post(route('destination-goteborg.rooms.store'), ['name' => 'B'])->assertSessionHasErrors('name');
        }

        foreach (range(1, 10) as $ignored) {
            $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertRedirect();
        }

        $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertTooManyRequests();
        $this->assertDatabaseCount('games', 10);
        $this->travel(61)->minutes();
        $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertRedirect();
    });

    it('returns 429 after 50 new rooms in an hour from one network', function () {
        $this->freezeTime();

        foreach (range(1, 50) as $number) {
            $this->actAsGuest("Guest {$number}")->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertRedirect();
        }

        $this->actAsGuest('Anna')->post(route('destination-goteborg.rooms.store'), ['name' => 'Anna'])->assertTooManyRequests();
    });

    it('answers a limited new room with the usual 429, not the room page', function () {
        $this->freezeTime();

        foreach (range(1, 10) as $ignored) {
            $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertRedirect();
        }

        $this->post(route('destination-goteborg.rooms.store'), ['name' => 'Bo'])->assertTooManyRequests()->assertSee('<title>Too Many Requests</title>', false);
    });

    it('returns 429 after 180 state requests in a minute', function () {
        $this->freezeTime();
        $game = $this->startRoom(['Anna', 'Bo']);

        foreach (range(1, 180) as $ignored) {
            $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertOk();
        }

        $this->getJson(route('destination-goteborg.matches.state.show', $game))->assertTooManyRequests();
        $this->actAsGuest('Bo')->getJson(route('destination-goteborg.matches.state.show', $game))->assertOk();
    });

    it('returns 429 after 1,800 state requests in a minute from one network', function () {
        $this->freezeTime();

        foreach (range(1, 1800) as $number) {
            $this->actAsGuest("Guest {$number}")->getJson('/games/destination-goteborg/matches/unknown/state')->assertNotFound();
        }

        $this->actAsGuest('Anna')->getJson('/games/destination-goteborg/matches/unknown/state')->assertTooManyRequests();
    });
});
