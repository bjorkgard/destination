<?php

use Illuminate\Support\Str;

it('sends an old game address to its new one for good', function (string $old, string $new) {
    $this->get($old)->assertStatus(301)->assertRedirect($new);
})->with([
    'a solo game' => ['/spel', '/games/destination-goteborg/play'],
    'a new room' => ['/spel/rum', '/games/destination-goteborg/rooms'],
    'the guide' => ['/spel/sa-spelar-du', '/games/destination-goteborg/how-to-play'],
    'a room, not a match' => ['/spel/rum/ABC234', '/games/destination-goteborg/rooms/ABC234'],
    'a flight' => ['/flyg/AbCdEfGhIjKlMnOpQrStU9', '/games/destination-goteborg/flights/AbCdEfGhIjKlMnOpQrStU9'],
]);

it('sends an old match address to its new one for good', function () {
    $id = Str::uuid7()->toString();

    $this->get("/spel/{$id}")->assertStatus(301)->assertRedirect("/games/destination-goteborg/matches/{$id}");
});

it('sends the front page to the play page for now', function () {
    $this->get('/games/destination-goteborg')->assertStatus(302)->assertRedirect(route('destination-goteborg.play.create'));
});

it('lands an old room link on the room', function () {
    $room = $this->createRoom();

    $response = $this->actAsGuest('Anna')->followingRedirects()->get('/spel/rum/'.strtolower($room->code))->assertOk();

    expect($response->inertiaPage()['component'])->toBe('destination-goteborg/pages/rooms/show')
        ->and($response->inertiaProps('status'))->toBe('lobby');
});

it('does not redirect an old address that is no flight, room or match', function (string $old) {
    $this->get($old)->assertNotFound();
})->with([
    'a flight token too short' => ['/flyg/AbCdEf'],
    'a flight token with a sign' => ['/flyg/AbCdEfGhIjKlMnOpQrSt-9'],
    'a room code with a 1' => ['/spel/rum/ABC123'],
    'a match that is no id' => ['/spel/not-an-id'],
]);

it('does not turn an old form post into a visit', function (string $old) {
    $this->post($old)->assertMethodNotAllowed();
})->with(['/spel', '/spel/rum']);
