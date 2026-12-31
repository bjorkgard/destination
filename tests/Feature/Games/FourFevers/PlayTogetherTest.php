<?php

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\TakeBack;
use App\Games\FourFevers\Event;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\MoveKind;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;

/** The hand of someone whom one more card puts over the limit. */
const FULL_HAND = ['airlift', 'porto', 'dakar', 'tunis', 'hanoi', 'perth', 'havana'];

beforeEach(function () {
    $this->freezeSecond();

    // Anna has the turn, and can give Bo her card.
    $this->pair = fn (array $cardsOfBo = [], mixed ...$changes): Game => $this->roomAt(['Anna', 'Bo'], [
        [Role::OperationsExpert, 'goteborg', ['goteborg', 'riga']],
        [Role::Scientist, 'goteborg', $cardsOfBo],
    ], ...$changes);
    $this->positionOf = fn (Game $game) => MatchState::of($game->refresh())->position;
    $this->leave = fn (Game $game, int $seat) => $this->playAs($game, $seat)->delete(route('four-fevers.matches.seat.destroy', $game))
        ->assertRedirectToRoute('four-fevers.rooms.create');
    $this->sitDown = fn (Game $game, int $seat) => $this->playAs($game, $seat)->postJson(route('four-fevers.matches.seat.store', $game))
        ->assertOk()
        ->assertJsonPath('version', $game->refresh()->version);

    // Let the turn of each person run out, until it is the turn of the seat again with that many missed turns.
    $this->missTurns = function (Game $game, int $turns): void {
        for ($turn = 0; $turn < $turns; $turn++) {
            $this->letTimeRunOut($game);
            $this->letBotsPlay($game);
        }
    };
});

it('lets each person play in their own turn, and refuses an outdated move', function () {
    $game = ($this->pair)();
    $seen = $game->version;

    expect($this->choicesOf($game, 1))->toBe([]);
    $this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'));
    expect($game->version)->toBe($seen + 1)
        ->and($this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'goteborg'), version: $seen))->toBeNull()
        ->and($this->playAs($game, 1)->sendAction($game, $game->version, 0)->status())->toBe(422)
        ->and(($this->positionOf)($game)->seats[0]->cityId)->toBe('helsinki')
        ->and($game->version)->toBe($seen + 1);
});

it('gives each of two browsers its own seat in the same match, which both then see change', function () {
    $game = ($this->pair)();

    foreach ([0 => ['You', 'Bo'], 1 => ['Anna', 'You']] as $seat => $names) {
        $page = $this->playAs($game, $seat)->get(route('four-fevers.matches.show', $game))->assertOk();
        expect($page->inertiaProps('match.seat'))->toBe($seat)
            ->and(array_column($page->inertiaProps('match.seats'), 'name'))->toBe($names)
            ->and($page->inertiaProps('match.legalActions') === [])->toBe($seat === 1);
    }

    $this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'));

    foreach ([0, 1] as $seat) {
        expect($this->seenBy($game, $seat))->version->toBe($game->version)
            ->seats->{0}->cityId->toBe('helsinki');
    }
});

it('gives a browser that comes back the current position and what it missed', function () {
    $game = ($this->pair)();
    $seen = $game->version;

    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $this->act($game, 1, new Answer(false));
    $this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'));
    $back = $this->seenBy($game, 1, ['since' => $seen]);

    expect($back['version'])->toBe($seen + 3)
        ->and($back['seats'][0]['cityId'])->toBe('helsinki')
        ->and(array_column($back['events'], 'type'))->toBe(['share_asked', 'share_refused', 'pawn_moved'])
        ->and($this->seenBy($game, 1, ['since' => $game->version])['events'])->toBe([]);
});

it('answers a late yes with 409 and the match in which the time has led to a no', function () {
    $game = ($this->pair)();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $version = $game->version;
    $this->travelTo($game->deadline_at->addSeconds(2));

    $this->playAs($game, 1)->sendAction($game, $version, 0)
        ->assertConflict()
        ->assertJsonPath('version', $version + 1)
        ->assertJsonPath('question', null)
        ->assertJsonPath('seats.0.cards', ['goteborg', 'riga'])
        ->assertJsonPath('clock.kind', 'turn');
});

it('asks a teammate, and the person with the turn can take back what the teammate said yes to', function () {
    $game = ($this->pair)(FULL_HAND);
    $before = ($this->positionOf)($game);
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    expect($this->choicesOf($game, 0))->toBe([])
        ->and($this->choicesOf($game, 1))->toEqual([new Answer(true), new Answer(false)]);

    $this->act($game, 1, new Answer(true));
    expect(array_last($this->choicesOf($game, 1))->card)->toBe('goteborg');
    $this->act($game, 1, array_last($this->choicesOf($game, 1)));

    $this->act($game, 0, new TakeBack);

    expect(($this->positionOf)($game))->toEqual($before);
});

it('discards for the receiver of an eighth card who is gone, plays no event for them, and goes on where the turn stopped', function () {
    // A bot in the turn would play this event, since Denver is worse than what any card is worth.
    $game = ($this->pair)(['resilient-population', ...array_slice(FULL_HAND, 1)], infectionDeck: ['riga', 'porto'], infectionDiscard: ['denver', 'busan'], pieces: ['denver' => ['ember' => 3, 'moss' => 3, 'glass' => 3]]);
    $this->travel(10)->seconds();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $this->act($game, 1, new Answer(true));
    $version = $game->version;
    expect($this->waitingOf($game))->toBe([WaitingKind::Discard, 1, 60]);

    $this->letTimeRunOut($game);

    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 170])
        ->and(($this->positionOf)($game)->seats[1]->cards)->toHaveCount(7)
        ->and(($this->positionOf)($game)->actionsLeft)->toBe(3)
        ->and($game->events()->where('version', '>', $version)->pluck('type')->all())->toBe(['card_discarded'])
        ->and($game->seats[1]->missed_turns)->toBe(0)
        ->and(array_last($this->choicesOf($game, 0)))->toEqual(new TakeBack);
});

it('discards what a normal bot would for the one who is gone, a card that nobody needs and not the event', function () {
    $game = ($this->pair)(FULL_HAND, cured: [Fever::Ember]);
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));
    $this->act($game, 1, new Answer(true));

    $this->letTimeRunOut($game);

    $discarded = $game->events()->orderByDesc('sequence')->first();
    expect($discarded->type)->toBe('card_discarded')
        ->and($discarded->public)->toEqualCanonicalizing(['seat' => 1, 'card' => 'havana', 'why' => ['kind' => 'spare']]);
});

it('asks the person for nothing more in the turn after a no or no answer in time', function (bool $isAnswered) {
    // The bot in seat 1 can drive the pawn to the station, or send it to the pawn that stands there.
    $game = $this->roomAt(['Anna'], [
        [Role::Scientist, 'helsinki', ['busan', 'cebu', 'hanoi', 'perth']],
        [Role::Dispatcher, 'goteborg', []],
    ], phase: Phase::InfectionCard, infectionCardsLeft: 1, infectionDeck: ['denver', 'halifax', 'havana', 'busan', 'salvador'], infectionDiscard: []);
    $game->seats[1]->update(['bot_level' => BotLevel::Normal]);
    $this->act($game, 0, new GoOn);
    $this->letBotsPlay($game);
    $version = $game->version;
    expect($this->waitingOf($game)[0])->toBe(WaitingKind::Answer)
        ->and($game->events()->orderByDesc('sequence')->first())->type->toBe('move_asked')->public->toMatchArray(['askedSeat' => 0, 'cityId' => 'goteborg']);

    if ($isAnswered) {
        $this->act($game, 0, new Answer(false));
    } else {
        $this->letTimeRunOut($game);
    }

    $this->letBotsPlay($game);

    $next = $game->events()->where('version', '>', $version)->orderBy('sequence')->get();
    expect($next->pluck('type')->first())->toBe('move_refused')
        ->and($next->whereIn('type', ['move_asked', 'share_asked'])->all())->toBe([])
        ->and($next->pluck('type'))->toContain('turn_started')
        ->and(MatchState::of($game->refresh())->declined)->toBe([]);
})->with(['a no' => true, 'no answer in time' => false]);

it('takes no answer for a no', function () {
    $game = ($this->pair)();
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));

    $this->letTimeRunOut($game);

    expect(($this->positionOf)($game)->seats[0]->cards)->toBe(['goteborg', 'riga'])
        ->and($game->events()->orderByDesc('sequence')->value('type'))->toBe('share_refused')
        ->and($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180]);
});

it('leaves the cards of a Forecast as they were when there is no order in time', function () {
    $game = ($this->pair)([], forecastSeat: 1);
    $deck = ($this->positionOf)($game)->infectionDeck;
    expect($this->waitingOf($game))->toBe([WaitingKind::Forecast, 1, 60]);

    $this->letTimeRunOut($game);

    expect(($this->positionOf)($game)->infectionDeck)->toBe($deck)
        ->and(($this->positionOf)($game)->forecastSeat)->toBeNull();
});

it('lays the cards of a Forecast in the order that its player sends', function () {
    $game = ($this->pair)([], forecastSeat: 1);
    $cards = array_reverse(array_slice(($this->positionOf)($game)->infectionDeck, 0, 6));

    $this->act($game, 1, new OrderForecast([]), $cards);

    expect(array_slice(($this->positionOf)($game)->infectionDeck, 0, 6))->toBe($cards);
});

it('lets a normal bot finish a missed turn, and gives it the seat after two in a row', function () {
    $game = ($this->pair)();
    $this->letTimeRunOut($game);
    expect($game->seats[0])->missed_turns->toBe(1)->held_by_bot->toBeFalse()
        ->and(MatchState::of($game)->botLevels($game))->toBe([0 => BotLevel::Normal])
        ->and($this->choicesOf($game, 0))->toBe([])
        ->and($this->waitingOf($game))->toBe([WaitingKind::Bot, 0, null]);

    $this->letBotsPlay($game);
    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 1, 180])
        ->and(MatchState::of($game)->botLevels($game))->toBe([]);

    ($this->missTurns)($game, 1);
    $this->letTimeRunOut($game);
    expect($game->seats[0])->missed_turns->toBe(2)->held_by_bot->toBeTrue()
        ->and(MatchState::of($game)->botLevels($game))->toBe([0 => BotLevel::Normal]);
});

it('tells everyone whose turn a bot finishes, also while someone has pressed "Wait"', function () {
    $game = ($this->pair)(['airlift']);
    expect($this->seenBy($game, 1)['botTurn'])->toBeNull();

    $this->letTimeRunOut($game);
    $this->playAs($game, 1)->sendPause($game, $game->version, true)
        ->assertOk()
        ->assertJsonPath('clock.kind', 'event')
        ->assertJsonPath('botTurn', 0);
    expect($this->seenBy($game, 0)['botTurn'])->toBe(0);
});

it('has no turn that a bot finishes when the match is over', function () {
    $game = ($this->pair)([], playerDeck: []);
    $this->letTimeRunOut($game);

    $this->letBotsPlay($game);

    expect($this->seenBy($game, 0))->status->toBe('finished')->botTurn->toBeNull()
        ->and(MatchState::of($game->refresh())->botTurn)->toBe(0);
});

it('counts missed turns from the start again after a move', function () {
    $game = ($this->pair)();
    $game->seats[0]->update(['missed_turns' => 1]);

    $this->act($game, 0, new Move(MoveKind::DriveOrFerry, 'helsinki'));
    expect($game->seats[0]->refresh()->missed_turns)->toBe(0);

    $this->letTimeRunOut($game);
    expect($game->seats[0]->refresh())->missed_turns->toBe(1)->held_by_bot->toBeFalse();
});

it('gives the seat back to the person, who plays from the next turn', function () {
    $this->useCautiousBots();
    $game = ($this->pair)();
    ($this->leave)($game, 0);
    expect($this->waitingOf($game))->toBe([WaitingKind::Bot, 0, null])
        ->and($game->seatOf($this->guestHash('Anna'), null)?->seat)->toBe(0);

    ($this->sitDown)($game, 0);
    expect($game->refresh()->seats[0])->held_by_bot->toBeFalse()->missed_turns->toBe(0)
        ->and($this->waitingOf($game))->toBe([WaitingKind::Bot, 0, null])
        ->and($this->choicesOf($game, 0))->toBe([]);

    $this->letBotsPlay($game);
    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 1, 180]);
    ($this->missTurns)($game, 1);

    expect($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180])
        ->and($this->choicesOf($game, 0))->not->toBe([]);
});

it('lets a person who takes the seat back in the turn of another answer at once', function () {
    $game = ($this->pair)();
    ($this->leave)($game, 1);
    ($this->sitDown)($game, 1);

    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));

    expect($this->waitingOf($game))->toBe([WaitingKind::Answer, 1, 60]);
});

it('keeps what the seat has and lets the bot say yes when someone who is asked leaves', function () {
    $game = ($this->pair)(['porto']);
    MatchState::of($game)->with(position: ($this->positionOf)($game)->withSeat(1, storedEvent: Event::Airlift))->put($game);
    $game->save();
    $before = ($this->positionOf)($game)->seats[1];
    $this->act($game, 0, new ShareKnowledge('goteborg', 0, 1));

    ($this->leave)($game, 1);

    expect(($this->positionOf)($game)->seats[1])->toEqual($before->with(cards: ['porto', 'goteborg']))
        ->and($this->waitingOf($game))->toBe([WaitingKind::Turn, 0, 180]);
});

it('changes nothing when someone leaves twice or takes back a seat that they have', function () {
    $game = ($this->pair)();
    ($this->sitDown)($game, 1);
    $version = $game->refresh()->version;

    ($this->leave)($game, 1);
    ($this->leave)($game, 1);

    expect($game->refresh()->version)->toBe($version + 1);
});

it('lets the bots play to the end when every person has left, and the result is early for them', function () {
    $this->useCautiousBots();
    $game = $this->startRoom(['Anna', 'Bo'], 1);
    ($this->leave)($game, 0);
    ($this->leave)($game, 1);

    $this->letBotsPlay($game);

    expect($game->refresh()->status)->toBe(GameStatus::Finished)
        ->and($this->waitingOf($game))->toBe([WaitingKind::Nobody, null, null])
        ->and($game->seats->pluck('left_early')->all())->toBe([true, true, false]);

    $finished = $game->getAttributes();
    ($this->sitDown)($game, 0);
    ($this->leave)($game, 0);
    expect($game->refresh()->getAttributes())->toBe($finished)
        ->and($game->seats[0]->left_early)->toBeTrue();
});

it('plays a whole match with easy bots and people who come and go', function () {
    $game = $this->startRoom(['Anna', 'Bo'], 2);

    for ($step = 0; $step < 2000 && $game->refresh()->status === GameStatus::Playing; $step++) {
        [$kind, $seat] = $this->waitingOf($game);

        match (true) {
            $kind === WaitingKind::Bot => $this->letBotsPlay($game),
            $kind === WaitingKind::Turn && $step % 3 === 0 && $this->choicesOf($game, $seat)[0] instanceof Move => $this->act($game, $seat, $this->choicesOf($game, $seat)[0]),
            $kind === WaitingKind::Turn && $step % 7 === 1 => ($this->leave)($game, $seat),
            default => $this->letTimeRunOut($game),
        };

        foreach ($game->refresh()->seats->where('held_by_bot', true) as $held) {
            if ($game->status === GameStatus::Playing && $step % 5 === 0) {
                ($this->sitDown)($game, $held->seat);
            }
        }
    }

    expect($game->status)->toBe(GameStatus::Finished)
        ->and($game->events()->orderBy('sequence')->pluck('sequence')->all())->toBe(range(1, $game->events()->count()));
});
