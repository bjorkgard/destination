<?php

beforeEach(function () {
    $this->withoutVite();
});

it('shares the version from the VERSION file', function () {
    $props = $this->get(route('home'))->assertOk()->inertiaPage()['props'];

    expect($props['version'] ?? null)
        ->toMatch('/^\d+(\.\d+){3}$/')
        ->toBe(trim(file_get_contents(base_path('VERSION'))));
});
