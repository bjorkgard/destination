<?php

use App\Games\GameRegistry;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Fixtures\Games\TicTacToe\TicTacToe;

/*
 * The quickstart module of docs/adding-a-game.md, kept as a fixture. It proves the server side only: the sync, the
 * routes and the page name. The fixture has no page file, so the page itself is proven by opening it with npm run dev.
 */

beforeEach(function () {
    config(['games.manifests' => [TicTacToe::class], 'inertia.testing.ensure_pages_exist' => false]);
    $this->withoutVite();

    // As routes/web.php loads the routes file of every game, inside the web middleware group.
    foreach (app(GameRegistry::class)->routeFiles() as $file) {
        Route::middleware('web')->group($file);
    }

    Route::getRoutes()->refreshNameLookups();
});

it('syncs the module at its first version', function () {
    $this->artisan('games:sync')
        ->expectsOutputToContain('tic-tac-toe: created')
        ->assertSuccessful();

    $this->assertDatabaseHas('board_games', ['key' => 'tic-tac-toe', 'slug' => 'tic-tac-toe', 'version' => '1.0.0', 'is_beta' => true]);
});

it('routes the module under games/<slug> with <slug>. names, in the web middleware group', function () {
    $route = Route::getRoutes()->getByName('tic-tac-toe.play.show');

    expect($route?->uri())->toBe('games/tic-tac-toe/play')
        ->and($route?->gatherMiddleware())->toContain('web');
});

it('renders the first page by its <slug>/pages/... name', function () {
    $this->get('/games/tic-tac-toe/play')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('tic-tac-toe/pages/play'));
});

it('is a beta game', function () {
    expect(app(TicTacToe::class)->isBeta())->toBeTrue();
});

it('answers 404 to everyone without beta access')->todo('T12: 404 without beta access');
