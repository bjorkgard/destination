<?php

beforeEach(function () {
    $this->withoutVite();
});

it('takes the appearance from the cookie', function (string $appearance) {
    $this->withUnencryptedCookie('appearance', $appearance)->get('/')
        ->assertOk()
        ->assertSee("const appearance = '{$appearance}';", escape: false);
})->with(['light', 'dark', 'system']);

it('ignores any other appearance cookie, which the visitor can write', function (string $appearance) {
    $html = $this->withUnencryptedCookie('appearance', $appearance)->get('/')->assertOk()->getContent();

    expect($html)->toContain("const appearance = 'system';")
        ->not->toContain('alert');
})->with([
    'script' => ["dark';alert(1);'"],
    'unknown' => ['alert'],
]);
