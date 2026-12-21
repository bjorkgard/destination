<?php

use App\Models\User;

beforeEach(function () {
    $this->withoutVite();
});

it('shares no navigation from the server, for a guest or a player', function (bool $isPlayer) {
    if ($isPlayer) {
        $this->actingAs(User::factory()->create());
    }

    $props = $this->get(route('home'))->assertOk()->inertiaPage()['props'];

    foreach (['pageLinks', 'menu', 'sidebarOpen'] as $name) {
        expect(array_key_exists($name, $props))->toBeFalse("[shell.shared-navigation] Unexpected shared prop \"{$name}\". Put links in resources/js/components/shell/page-links.ts and remove the prop from HandleInertiaRequests::share()");
    }
})->with(['guest' => [false], 'player' => [true]]);
