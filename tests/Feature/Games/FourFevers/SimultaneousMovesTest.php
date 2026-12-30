<?php

use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\State\Question;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

/**
 * Run each code in a process of its own while the match is locked, and unlock it when all of them wait for it.
 *
 * @param  list<string>  $codes  In the order in which they come to the lock.
 * @return list<string> What each of them printed.
 */
function raceForMatch(Game $game, array $codes): array
{
    DB::beginTransaction();
    Game::query()->lockForUpdate()->findOrFail($game->id);
    $processes = [];

    foreach ($codes as $index => $code) {
        // The sync queue would run the jobs of a room at once, without their delay.
        $processes[] = Process::path(base_path())->env(['QUEUE_CONNECTION' => 'database'])->start([PHP_BINARY, 'artisan', 'tinker', '--execute', $code]);
        $waitUntil = hrtime(true) + 20e9;

        while (DB::table('performance_schema.data_locks')->where('lock_status', 'WAITING')->count() <= $index) {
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

        $goOn = "echo app(App\\Games\\FourFevers\\Actions\\PlayAction::class)->handle(
            App\\Models\\Game::find('{$game->id}'), App\\Models\\GameSeat::find({$game->load('seats')->seats[0]->id}), {$game->version}, 1,
        ) === null ? 'outdated' : 'played';";
        $printed = raceForMatch($game, [$goOn, $goOn]);

        expect($printed)->toBe(['played', 'outdated'])
            ->and($game->fresh()->version)->toBe($game->version + 1)
            ->and($game->events()->count())->toBe($eventsBefore + 1)
            ->and(MatchState::of($game->fresh())->position->phase->value)->toBe('draw');
    } finally {
        Game::query()->delete();
    }
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

it('carries out exactly one of an answer and the end of its time that come at once', function (bool $isAnswerFirst) {
    DB::rollBack();

    try {
        $game = $this->roomAt(['Anna', 'Bo'], [
            [Role::OperationsExpert, 'goteborg', ['goteborg']],
            [Role::Scientist, 'goteborg', []],
        ], question: new Question(0, 1, new ShareKnowledge('goteborg', 0, 1)));
        $answer = "echo app(App\\Games\\FourFevers\\Actions\\PlayAction::class)->handle(
            App\\Models\\Game::find('{$game->id}'), App\\Models\\GameSeat::find({$game->seats[1]->id}), {$game->version}, 0,
        ) === null ? 'outdated' : 'played';";
        $end = "app(App\\Games\\FourFevers\\Actions\\EndTime::class)->handle('{$game->id}', Carbon\\CarbonImmutable::parse('{$game->deadline_at->toIso8601String()}')); echo 'ended';";

        $printed = raceForMatch($game, $isAnswerFirst ? [$answer, $end] : [$end, $answer]);

        expect($printed)->toBe($isAnswerFirst ? ['played', 'ended'] : ['ended', 'outdated'])
            ->and($game->fresh()->version)->toBe($game->version + 1)
            ->and($game->events()->pluck('type')->all())->toBe([$isAnswerFirst ? 'card_shared' : 'share_refused']);
    } finally {
        Game::query()->delete();
        DB::table('jobs')->delete();
    }
})->with(['the answer first' => true, 'the end first' => false])
    ->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');
