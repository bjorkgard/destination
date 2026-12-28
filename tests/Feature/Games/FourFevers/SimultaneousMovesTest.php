<?php

use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

/**
 * Send the same "go on" from two processes while the match is locked, and unlock it when both wait for it.
 *
 * @return list<string> What each of them printed.
 */
function raceToGoOn(Game $game): array
{
    $code = "echo app(App\\Games\\FourFevers\\Actions\\PlayAction::class)->handle(
        App\\Models\\Game::find('{$game->id}'), App\\Models\\GameSeat::find({$game->seats[0]->id}), {$game->version}, 1,
    ) === null ? 'outdated' : 'played';";
    DB::beginTransaction();
    Game::query()->lockForUpdate()->findOrFail($game->id);
    $processes = [];

    foreach (range(1, 2) as $count) {
        $processes[] = Process::path(base_path())->start([PHP_BINARY, 'artisan', 'tinker', '--execute', $code]);
        $waitUntil = hrtime(true) + 20e9;

        while (DB::table('performance_schema.data_locks')->where('lock_status', 'WAITING')->count() < $count) {
            if (hrtime(true) > $waitUntil || ! end($processes)->running()) {
                DB::rollBack();
                throw new RuntimeException('The process never waited for the match: '.end($processes)->latestOutput());
            }

            usleep(20_000);
        }
    }

    DB::commit();

    return array_map(fn ($process) => trim($process->wait()->throw()->output()), $processes);
}

it('plays exactly one of two moves that are sent at once', function () {
    // Other connections see only what is stored for good, so the transaction around the test ends here and the test
    // deletes its own rows.
    DB::rollBack();

    try {
        $game = $this->playAsGuest()->matchAt([
            [Role::Scientist, 'goteborg', ['one-quiet-night']],
            [Role::OperationsExpert, 'goteborg', []],
        ], activeSeat: 1);
        $eventsBefore = $game->events()->count();

        $printed = raceToGoOn($game->load('seats'));

        expect($printed)->toBe(['played', 'outdated'])
            ->and($game->fresh()->version)->toBe($game->version + 1)
            ->and($game->events()->count())->toBe($eventsBefore + 1)
            ->and(MatchState::of($game->fresh())->position->phase->value)->toBe('draw');
    } finally {
        Game::query()->delete();
    }
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');
