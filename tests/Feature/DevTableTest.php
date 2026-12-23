<?php

use Illuminate\Http\Request;

afterEach(function () {
    unset($_SERVER['APP_ENV']);
    // TrustHosts sets them on the request class, which outlives the application.
    Request::setTrustedHosts([]);
});

it('shows a preview only where the site is developed or tested', function (string $environment, int $status) {
    // The routes are chosen when the application starts, as on the server.
    $_SERVER['APP_ENV'] = $environment;
    $this->refreshApplication();
    $this->withoutVite();
    $site = 'https://'.parse_url(config('app.url'), PHP_URL_HOST);

    // A page without the database, which is empty now, shows that the site itself answers there.
    $this->get("{$site}/privacy")->assertOk();
    $this->get("{$site}/dev/table")->assertStatus($status);
    $this->get("{$site}/dev/lobby")->assertStatus($status);
})->with([
    'testing' => ['testing', 200],
    'local' => ['local', 200],
    'staging' => ['staging', 404],
    'production' => ['production', 404],
]);
