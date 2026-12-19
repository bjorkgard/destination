<?php

use App\Games\DestinationGoteborg\MatchState;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;

/**
 * Run two pieces of code in processes of their own while the game is locked, and unlock it when both wait for it. The
 * first in the queue gets it first.
 *
 * @return list<string> What each of them printed.
 */
function race(Game $game, string ...$codes): array
{
    DB::beginTransaction();
    Game::query()->lockForUpdate()->findOrFail($game->id);
    $processes = [];

    foreach ($codes as $code) {
        // The sync queue would run the job for the next deadline at once.
        $processes[] = Process::path(base_path())
            ->env(['QUEUE_CONNECTION' => 'database'])
            ->start([PHP_BINARY, 'artisan', 'tinker', '--execute', $code]);
        $waitUntil = hrtime(true) + 20e9;

        while (DB::table('performance_schema.data_locks')->where('lock_status', 'WAITING')->count() < count($processes)) {
            if (hrtime(true) > $waitUntil || ! end($processes)->running()) {
                DB::rollBack();
                throw new RuntimeException('The process never waited for the game: '.end($processes)->latestOutput());
            }

            usleep(20_000);
        }
    }

    DB::commit();

    return array_map(fn ($process) => trim($process->wait()->throw()->output()), $processes);
}

function moveCode(Game $game, int $action): string
{
    $seat = $game->seats[MatchState::of($game)->activeSeat]->id;

    return "echo app(App\\Games\\DestinationGoteborg\\Actions\\PlayAction::class)->handle(
        App\\Models\\Game::find('{$game->id}'), App\\Models\\GameSeat::find({$seat}), {$game->version}, {$action},
    ) === null ? 'outdated' : 'played';";
}

function timeoutCode(Game $game): string
{
    return "app()->call([
        new App\\Games\\DestinationGoteborg\\Jobs\\EndTurnAtDeadline('{$game->id}', Illuminate\\Support\\Facades\\Date::parse('{$game->deadline_at->toJSON()}')),
        'handle',
    ]); echo 'done';";
}

beforeEach(function () {
    // Play in a room whose next card ends the turn. Other connections see only what is stored for good, so the
    // transaction around the test ends here and the test deletes its own rows.
    $this->withLastCardToDraw = function (callable $test): void {
        DB::rollBack();

        try {
            $game = $this->startRoom(['Anna', 'Bo']);
            $this->keepStartingTrips($game, ['Anna', 'Bo']);
            $actions = $this->actAsGuest($this->personToAct($game))->getJson(route('destination-goteborg.matches.state.show', $game))->json('legalActions');
            $this->sendAction($game, $game->version, array_search('draw_blind', array_column($actions, 'kind'), true))->assertOk();

            // The time is up now, so the deadline of the next turn is another one.
            $game->refresh()->deadline_at = now()->startOfSecond();
            $game->save();

            $test($game, MatchState::of($game)->activeSeat);
        } finally {
            Game::query()->delete();
            DB::table('jobs')->delete();
        }
    };
});

it('lets exactly one win when a move and the end of the time meet', function (bool $isMoveFirst) {
    ($this->withLastCardToDraw)(function (Game $game, int $seat) use ($isMoveFirst) {
        $codes = [moveCode($game, 0), timeoutCode($game)];

        $printed = race($game, ...($isMoveFirst ? $codes : array_reverse($codes)));

        $after = $game->fresh();
        expect($printed)->toBe($isMoveFirst ? ['played', 'done'] : ['done', 'outdated'])
            ->and($after->version)->toBe($game->version + 1)
            ->and(MatchState::of($after)->seats[$seat]->cards)->toHaveCount(6)
            ->and(MatchState::of($after)->activeSeat)->toBe(1 - $seat)
            ->and($after->seats[$seat]->missed_turns)->toBe($isMoveFirst ? 0 : 1);
    });
})->with(['move first' => true, 'time first' => false])
    ->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

it('lets exactly one of two simultaneous moves win', function () {
    ($this->withLastCardToDraw)(function (Game $game, int $seat) {
        $printed = race($game, moveCode($game, 0), moveCode($game, 1));

        $after = $game->fresh();
        expect($printed)->toBe(['played', 'outdated'])
            ->and($after->version)->toBe($game->version + 1)
            ->and(MatchState::of($after)->seats[$seat]->cards)->toHaveCount(6);
    });
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

it('gives the last seat of a room to exactly one of two who join at once', function () {
    // Other connections see only what is stored for good, so the transaction around the test ends here.
    DB::rollBack();

    try {
        $room = $this->createRoom(['Anna', 'Bo', 'Cia', 'Dag']);
        $join = fn (string $name) => "app(App\\Games\\DestinationGoteborg\\Actions\\JoinRoom::class)->handle(
            App\\Models\\Game::find('{$room->id}'), '{$name}', '{$this->guestHash($name)}', null,
        ); echo 'done';";

        race($room, $join('Eva'), $join('Fia'));

        expect($room->seats()->orderBy('seat')->pluck('seat')->all())->toBe([0, 1, 2, 3, 4]);
    } finally {
        Game::query()->delete();
        DB::table('jobs')->delete();
    }
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

beforeEach(function () {
    // Start a room for Anna and a bot, and let Anna draw cards until the bot is to act. Other connections see only what
    // is stored for good, so the transaction around the test ends here and the test deletes its own rows.
    $this->withBotsTurn = function (callable $run): void {
        DB::rollBack();

        try {
            $game = $this->startRoom(['Anna'], ['normal']);
            $this->keepStartingTrips($game, ['Anna']);

            while (! MatchState::isBotsTurn($game)) {
                $this->sendAction($game, $game->version, 0)->assertOk();
                $game->refresh();
            }

            $run($game);
        } finally {
            Game::query()->delete();
            DB::table('jobs')->delete();
        }
    };
});

function botActsCode(Game $game): string
{
    return "app(App\\Games\\DestinationGoteborg\\Actions\\PlayBotTurn::class)->oneAction('{$game->id}', {$game->version}); echo 'done';";
}

function annaCode(string $action, Game $game): string
{
    $id = $game->seats[0]->id;

    return "app(App\\Games\\DestinationGoteborg\\Actions\\{$action}::class)->handle(
        App\\Models\\Game::find('{$game->id}'), App\\Models\\GameSeat::find({$id}),
    ); echo 'done';";
}

// Without the lock, the second one starts from the game as it was before the bot acted and writes that over it.
it('takes a seat back after a bot has acted, not before', function () {
    ($this->withBotsTurn)(function (Game $game) {
        $game->seats[0]->update(['held_by_bot' => true, 'missed_turns' => 2]);

        $race = race($game, botActsCode($game), annaCode('TakeBackSeat', $game));

        expect($race)->toBe(['done', 'done'])
            ->and($game->fresh()->version)->toBe($game->version + 2)
            ->and($game->seats[0]->fresh()->held_by_bot)->toBeFalse();
    });
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

it('gives a seat to a bot after a bot has acted, not before', function () {
    ($this->withBotsTurn)(function (Game $game) {
        $race = race($game, botActsCode($game), annaCode('LeaveGame', $game));

        expect($race)->toBe(['done', 'done'])
            ->and($game->fresh()->version)->toBe($game->version + 2)
            ->and($game->seats[0]->fresh()->left_at)->not->toBeNull();
    });
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');

it('lets a bot act once when two jobs for the same version meet', function () {
    ($this->withBotsTurn)(function (Game $game) {
        $queued = DB::table('jobs')->count();

        $race = race($game, botActsCode($game), botActsCode($game));

        // Every new version queues the next job.
        expect($race)->toBe(['done', 'done'])
            ->and($game->fresh()->version)->toBe($game->version + 1)
            ->and(DB::table('jobs')->count())->toBe($queued + 1);
    });
})->skip(fn () => DB::getDriverName() !== 'mysql', 'Needs two connections to MySQL.');
