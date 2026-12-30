<?php

use App\Events\GameChanged;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Role;
use App\Games\FourFevers\WaitingKind;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;

/** The six cards that the Forecast shows, in the order of the deck, and one below them. */
const SHOWN_CARDS = ['havana', 'denver', 'salvador', 'manaus', 'cebu', 'perth'];
const FORECAST_DECK = [...SHOWN_CARDS, 'hanoi'];

beforeEach(function () {
    $this->freezeSecond();

    // Bo has played a Forecast in the turn of Anna.
    $this->game = $this->roomAt(['Anna', 'Bo'], [
        [Role::OperationsExpert, 'goteborg', []],
        [Role::Scientist, 'goteborg', []],
    ], forecastSeat: 1, infectionDeck: FORECAST_DECK);
    $this->order = array_reverse(SHOWN_CARDS);
    $this->deckOf = fn (Game $game): array => MatchState::of($game->refresh())->position->infectionDeck;
});

it('shows the others the order while it is laid, and leaves the clock and the deck as they were', function () {
    $game = $this->game;
    [$version, $deadline, $jobs] = [$game->version, $game->deadline_at, DB::table('jobs')->count()];
    $game->seats[1]->update(['missed_turns' => 1]);
    Event::fake([GameChanged::class]);
    $this->travel(20)->seconds();

    $this->playAs($game, 1)->sendForecast($game, $version, $this->order)
        ->assertOk()
        ->assertJsonPath('version', $version + 1)
        ->assertJsonPath('forecastDraft', $this->order);

    expect($this->seenBy($game, 0))->forecastDraft->toBe($this->order)->forecast->toBe(SHOWN_CARDS)
        ->and($this->waitingOf($game))->toBe([WaitingKind::Forecast, 1, 40])
        ->and($game->deadline_at)->toEqual($deadline)
        ->and(($this->deckOf)($game))->toBe(FORECAST_DECK)
        ->and($game->seats[1]->refresh()->missed_turns)->toBe(0);
    $this->assertDatabaseCount('jobs', $jobs);
    Event::assertDispatched(GameChanged::class, fn (GameChanged $event) => $event->version === $version + 1);
});

it('lays the cards in the order that the final move sends, whatever was shown before', function () {
    $game = $this->game;
    $final = ['perth', 'havana', 'denver', 'salvador', 'manaus', 'cebu'];
    $this->playAs($game, 1)->sendForecast($game, $game->version, $this->order)->assertOk();

    $this->act($game, 1, new OrderForecast([]), $final);

    expect(($this->deckOf)($game))->toBe([...$final, 'hanoi'])
        ->and($this->seenBy($game, 0))->forecastDraft->toBeNull()->forecast->toBeNull();
});

it('keeps the first order when time is up, and drops what was shown', function () {
    $game = $this->game;
    $this->playAs($game, 1)->sendForecast($game, $game->version, $this->order)->assertOk();

    $this->letTimeRunOut($game);

    expect(($this->deckOf)($game))->toBe(FORECAST_DECK)
        ->and($this->seenBy($game, 0))->forecastDraft->toBeNull()->forecast->toBeNull();
});

it('takes two orders that are sent with the same version, and changes nothing on a second press', function () {
    $game = $this->game;
    $seen = $game->version;
    $this->playAs($game, 1)->sendForecast($game, $seen, SHOWN_CARDS)->assertOk();

    $this->sendForecast($game, $seen, $this->order)->assertOk()->assertJsonPath('version', $seen + 2);
    $this->sendForecast($game, $seen, $this->order)->assertOk()->assertJsonPath('version', $seen + 2);

    expect(MatchState::of($game->refresh())->forecastDraft)->toBe($this->order);
});

it('answers an order after the time with 409 and the match without the Forecast', function () {
    $game = $this->game;
    $version = $game->version;
    $this->travelTo($game->deadline_at->addSeconds(2));
    $this->playAs($game, 1);

    // The first carries out the time. The second comes to a match that has gone on.
    foreach ([1, 2] as $ignored) {
        $this->sendForecast($game, $version, $this->order)
            ->assertConflict()
            ->assertJsonPath('version', $version + 1)
            ->assertJsonPath('forecast', null)
            ->assertJsonPath('forecastDraft', null);
    }

    expect(($this->deckOf)($game))->toBe(FORECAST_DECK);
});

it('refuses anything but an order of exactly the cards that wait', function (mixed $cards, string $field = 'cards') {
    $game = $this->game;
    $before = $game->getAttributes();

    $this->playAs($game, 1)->sendForecast($game, $game->version, $cards)->assertUnprocessable()->assertJsonValidationErrors($field);

    expect($game->refresh()->getAttributes())->toBe($before);
})->with([
    'nothing' => [null],
    'no cards' => [[]],
    'one too few' => [array_slice(SHOWN_CARDS, 1)],
    'one too many' => [FORECAST_DECK],
    'one twice' => [[...array_slice(SHOWN_CARDS, 1), 'denver']],
    'a card below them' => [[...array_slice(SHOWN_CARDS, 1), 'hanoi']],
    'not a list' => [['first' => 'havana']],
    'not text' => [[1, 2, 3, 4, 5, 6], 'cards.0'],
]);

it('refuses an order from anyone but its player', function () {
    $game = $this->game;
    $before = $game->getAttributes();

    $this->playAs($game, 0)->sendForecast($game, $game->version, $this->order)->assertUnprocessable()->assertJsonValidationErrors('cards');
    expect($game->refresh()->getAttributes())->toBe($before);

    // A bot lays the cards for someone who has left.
    $this->playAs($game, 1)->delete(route('four-fevers.matches.seat.destroy', $game));
    $version = $game->refresh()->version;
    $this->sendForecast($game, $version, $this->order)->assertUnprocessable();
    expect($game->refresh()->version)->toBe($version);
});

it('refuses an order in a solo match, which has nobody to show it to', function () {
    $game = $this->playAsGuest()->matchAt([[Role::Scientist, 'goteborg', []], [Role::Medic, 'goteborg', []]], forecastSeat: 0, infectionDeck: FORECAST_DECK);
    $before = $game->refresh()->getAttributes();

    $this->sendForecast($game, $game->version, $this->order)->assertUnprocessable();

    expect($game->refresh()->getAttributes())->toBe($before);
});
