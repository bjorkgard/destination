<?php

use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Actions\CreateRoom;
use App\Games\DestinationGoteborg\Actions\CreateSoloGame;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

/**
 * Run a test on the games table as it was before the board-game columns. MySQL ends the transaction around the test at
 * the first schema change, so the test ends it itself, deletes its own rows and puts the columns back.
 *
 * @param  callable(Migration): void  $test
 */
function beforeBoardGameColumns(callable $test): void
{
    DB::rollBack();
    $migration = require database_path('migrations/2026_12_18_062802_add_board_game_to_games_table.php');

    try {
        $migration->down();
        $test($migration);
    } finally {
        DB::table('games')->delete();

        if (! Schema::hasColumn('games', 'board_game_key')) {
            $migration->up();
        }
    }
}

it('gives a match stored before the migration the default key and no version', function () {
    beforeBoardGameColumns(function (Migration $migration) {
        $id = (string) Str::uuid();
        DB::table('games')->insert(['id' => $id, 'map_version' => 1, 'version' => 1, 'status' => 'lobby', 'created_at' => now(), 'updated_at' => now()]);

        $migration->up();

        expect((array) DB::table('games')->find($id))->toMatchArray(['board_game_key' => 'destination-goteborg', 'board_game_version' => null]);
    });
});

it('fills in the results of a match finished before the board-game columns, whatever games are registered', function () {
    $game = $this->startGame('normal');
    $this->playToTheEnd($game);
    $results = ['score', 'placement', 'trips_completed', 'trips_missed', 'longest_route', 'cars_by_type', 'claimed_routes', 'finished_at'];
    $stored = $game->seats()->get()->map->only([...$results, 'left_early'])->all();
    $row = Arr::except($game->refresh()->getRawOriginal(), ['board_game_key', 'board_game_version']);
    $seats = $game->seats->map(fn (GameSeat $seat) => [...$seat->getRawOriginal(), ...array_fill_keys($results, null)])->all();
    config(['games.manifests' => []]);

    beforeBoardGameColumns(function () use ($row, $seats, $game, $stored, $results) {
        DB::table('games')->insert($row);
        DB::table('game_seats')->insert($seats);

        (require database_path('migrations/2026_12_15_141003_fill_in_game_seat_results.php'))->up();

        expect($game->seats()->get()->map->only([...$results, 'left_early'])->all())->toEqual($stored);
    });
});

it('drops both columns on rollback', function () {
    beforeBoardGameColumns(function () {
        expect(Schema::getColumnListing('games'))->not->toContain('board_game_key')->not->toContain('board_game_version');
    });
});

it('gives a lobby the game version only when it starts', function () {
    $room = $this->createRoom(['Anna', 'Bo']);
    expect($room->board_game_version)->toBeNull();

    $this->actAsGuest('Anna')->post(route('destination-goteborg.rooms.start', $room))->assertSessionHasNoErrors();

    expect($room->refresh()->board_game_version)->toBe(app(DestinationGoteborg::class)->version());
});

it('sets the key when a room or a solo game is created, and the version when the solo game starts', function () {
    $room = app(CreateRoom::class)->handle('Anna', $this->guestHash('Anna'), null);
    $solo = app(CreateSoloGame::class)->handle([BotLevel::Easy], $this->guestHash('Bo'), null);

    expect($room->board_game_key)->toBe('destination-goteborg')
        ->and($room->board_game_version)->toBeNull()
        ->and($solo->board_game_key)->toBe('destination-goteborg')
        ->and($solo->board_game_version)->toBe(app(DestinationGoteborg::class)->version());
});

it('makes started matches with the key and version in the factory', function () {
    $game = Game::factory()->make();

    expect($game->board_game_key)->toBe('destination-goteborg')
        ->and($game->board_game_version)->toBe(app(DestinationGoteborg::class)->version());
});
