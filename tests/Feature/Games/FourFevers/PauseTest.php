<?php

use App\Games\FourFevers\Actions\ChangePause;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\PlayEvent;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Illuminate\Validation\ValidationException;

beforeEach(function () {
    $this->freezeSecond();
    $this->useCautiousBots();

    // Seat 1 has the turn, so Cia comes before Anna.
    $this->people = fn (): Game => $this->roomAt(['Anna', 'Bo', 'Cia'], [
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', []],
        [Role::Medic, 'goteborg', ['airlift']],
    ], activeSeat: 1);
    $this->withBot = fn (): Game => $this->roomAt(['Anna', 'Bo'], [
        [Role::Scientist, 'goteborg', ['one-quiet-night']],
        [Role::OperationsExpert, 'goteborg', ['airlift']],
        [Role::Medic, 'goteborg', []],
    ], activeSeat: 2);
    $this->press = function (Game $game, int $seat, bool $waits, ?int $version = null): ?Game {
        $pressed = app(ChangePause::class)->handle($game, $game->seats[$seat], $version ?? $game->refresh()->version, $waits);
        $game->refresh();

        return $pressed;
    };
});

it('gives two people who press "Wait" with the same version a time each, in turn order', function (array $order) {
    $game = ($this->people)();
    $seen = $game->version;
    $this->travel(20)->seconds();

    foreach ($order as $seat) {
        expect(($this->press)($game, $seat, true, $seen))->not->toBeNull();
    }

    expect($game->version)->toBe($seen + 2)
        ->and($this->waitingOf($game))->toBe([WaitingKind::Event, 2, 30])
        ->and($this->choicesOf($game, 0))->toBe([])
        ->and($this->choicesOf($game, 1))->toBe([]);

    $this->letTimeRunOut($game);
    expect($this->waitingOf($game))->toBe([WaitingKind::Event, 0, 30]);

    $this->act($game, 0, new PlayEvent(Event::OneQuietNight));
    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 1, 160]);
})->with(['Anna first' => [[0, 2]], 'Cia first' => [[2, 0]]]);

it('refuses a press after the match has gone on', function (bool $waits) {
    $game = ($this->people)();
    $seen = $game->version;
    $this->act($game, 1, new Pass);
    $before = $game->getAttributes();

    expect(($this->press)($game, 0, $waits, $seen))->toBeNull()
        ->and(($this->press)($game, 0, $waits, $game->version + 1))->toBeNull()
        ->and($game->getAttributes())->toBe($before);
})->with(['"Wait"' => true, '"Do not play"' => false]);

it('refuses a press after the time, also when the job is late, and the bot then goes on', function () {
    $game = ($this->withBot)();
    $seen = $game->version;
    $this->travelTo($game->deadline_at->addSeconds(2));

    expect(($this->press)($game, 0, true, $seen))->toBeNull()
        ->and($this->waitingOf($game))->toBe([WaitingKind::Bot, 2, null])
        ->and(($this->press)($game, 0, true, $seen))->toBeNull()
        ->and($game->version)->toBe($seen + 1);
});

it('refuses the same version of "Wait" when that time ran out, and takes the next one', function () {
    $game = ($this->people)();
    ($this->press)($game, 0, true);
    $seen = $game->version;
    $this->letTimeRunOut($game);

    expect(($this->press)($game, 0, true, $seen))->toBeNull()
        ->and($this->waitingOf($game)[0])->toBe(WaitingKind::Turn)
        ->and(($this->press)($game, 0, true))->not->toBeNull()
        ->and($this->waitingOf($game))->toBe([WaitingKind::Event, 0, 30]);
});

it('lets the bot go on when everyone who holds an event has said "Do not play"', function () {
    $game = ($this->withBot)();
    $seen = $game->version;
    $this->travel(5)->seconds();

    ($this->press)($game, 0, false, $seen);
    expect($this->waitingOf($game))->toBe([WaitingKind::Pause, null, 15]);
    ($this->press)($game, 1, false, $seen);
    expect($this->waitingOf($game))->toBe([WaitingKind::Bot, 2, null]);

    $this->travel(2)->seconds();
    $this->runDueJobs();

    // The next pause of the turn asks both again.
    expect($this->waitingOf($game))->toBe([WaitingKind::Pause, null, 20])
        ->and(MatchState::of($game)->passes)->toBe([]);
});

it('does not stop again in the turn for those who were silent, who can still press "Wait"', function () {
    $game = ($this->withBot)();
    ($this->press)($game, 0, false);

    $this->letTimeRunOut($game);
    expect(MatchState::of($game)->silent)->toBe([1])
        ->and($this->waitingOf($game))->toBe([WaitingKind::Bot, 2, null]);

    ($this->press)($game, 1, true);
    expect($this->waitingOf($game))->toBe([WaitingKind::Event, 1, 30]);

    ($this->press)($game, 1, false);
    expect($this->waitingOf($game))->toBe([WaitingKind::Bot, 2, null]);
});

it('changes nothing on a second press', function (bool $waits) {
    $game = ($this->withBot)();
    ($this->press)($game, 0, $waits);
    $before = $game->getAttributes();

    expect(($this->press)($game, 0, $waits))->not->toBeNull()
        ->and($game->getAttributes())->toBe($before);
})->with(['"Wait"' => true, '"Do not play"' => false]);

it('is only for a person who can play an event in the turn of another', function () {
    $game = ($this->people)();
    $solo = $this->playAsGuest()->matchAt([[Role::Scientist, 'goteborg', ['airlift']], [Role::Medic, 'goteborg', []]], activeSeat: 1);

    foreach ([[$game, 1], [$solo, 0]] as [$match, $seat]) {
        $version = $match->refresh()->version;

        expect(fn () => ($this->press)($match, $seat, true))->toThrow(ValidationException::class)
            ->and($match->refresh()->version)->toBe($version);
    }
});

it('counts a press as a sign that the person is there', function () {
    $game = ($this->withBot)();
    $game->seats[0]->update(['missed_turns' => 1]);

    ($this->press)($game, 0, false);

    expect($game->seats[0]->refresh()->missed_turns)->toBe(0);
});
