<?php

namespace App\Games\FourFevers\Http\Resources;

use App\Avatars\Avatars;
use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Events\GameChanged;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\State\GameState;
use App\Games\FourFevers\TakenActions;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameEvent;
use App\Models\GameSeat;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

/**
 * A match as the person who asks may see it. Only the fields listed here are sent, from the position without its secrets.
 * A room gets more fields than a solo match. The events are those after the version in the query parameter "since", or else those from the person's own last move on.
 *
 * @mixin Game
 */
class MatchResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Answer a change by a person. When the position that they acted on is outdated, the answer is 409 with the current match.
     *
     * @param  Game|null  $changed  Null when it is outdated.
     */
    public static function answer(Game $game, ?Game $changed): JsonResponse
    {
        return $changed === null
            ? self::make($game->refresh())->response()->setStatusCode(JsonResponse::HTTP_CONFLICT)
            : self::make($changed)->response();
    }

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $match = MatchState::of($this->resource);
        $own = $this->seatOf(IdentifyGuest::hash($request), $request->user()) ?? abort(404);
        $since = $request->query('since') === null ? $own->acted_version : min($request->integer('since'), $this->version);
        $avatars = app(Avatars::class);
        $engine = app(Engine::class);
        // Null for a solo match, see MatchState::personActions().
        $bots = $this->isRoom() ? $match->botLevels($this->resource) : null;
        $this->seats->loadMissing('user:id,avatar');
        // The match may have moved on since it was loaded.
        $events = fn (): HasMany => $this->events()->where('version', '<=', $this->version)->orderBy('sequence');
        // The event numbers where a turn started. The first turn has no event of its own.
        $turnStarts = $events()->where('type', 'turn_started')->pluck('sequence');

        return [
            ...self::fields(
                $engine,
                $match->position,
                id: $this->id,
                version: $this->version,
                status: $this->status,
                seat: $own->seat,
                people: $this->seats->mapWithKeys(fn (GameSeat $seat) => [$seat->seat => [
                    'name' => $seat->is($own) ? __('You') : $seat->name,
                    'avatar' => $avatars->shownTo($seat->user?->avatar, $request->user()),
                    'botLevel' => $seat->bot_level,
                    ...$bots === null ? [] : ['heldByBot' => $seat->held_by_bot],
                ]])->all(),
                actions: $match->personActions($engine, $own->seat, $bots),
                turns: 1 + $turnStarts->count(),
                turnEvents: $events()->where('sequence', '>', $turnStarts->last() ?? 0)->get(),
                events: $events()->where('version', '>', $since)->get(),
            ),
            ...$bots === null ? [] : $this->roomFields($match, $own, $engine, $bots),
        ];
    }

    /**
     * Get the fields of a solo match. The guide uses them too, for a match that is not stored.
     *
     * @param  array<int, array{name: string, avatar: mixed, botLevel: BotLevel|null, heldByBot?: bool}>  $people  By seat.
     * @param  list<Action>  $actions  What the person can choose from.
     * @param  iterable<GameEvent>  $turnEvents  Those of this turn, in order.
     * @param  iterable<GameEvent>  $events  Those to show, in order.
     * @return array<string, mixed>
     */
    public static function fields(
        Engine $engine,
        GameState $position,
        string $id,
        int $version,
        GameStatus $status,
        int $seat,
        array $people,
        array $actions,
        int $turns,
        iterable $turnEvents,
        iterable $events,
    ): array {
        $seen = $position->withoutSecrets();

        return [
            'id' => $id,
            'version' => $version,
            'status' => $status,
            'difficulty' => $seen->difficulty,
            'seat' => $seat,
            'seats' => array_map(fn (array $person, int $at) => [
                'name' => $person['name'],
                'avatar' => $person['avatar'],
                'botLevel' => $person['botLevel'],
                'role' => $seen->seats[$at]->role,
                'cityId' => $seen->seats[$at]->cityId,
                'cards' => $seen->seats[$at]->cards,
                'storedEvent' => $seen->seats[$at]->storedEvent,
                ...isset($person['heldByBot']) ? ['heldByBot' => $person['heldByBot']] : [],
            ], $people, array_keys($people)),
            'activeSeat' => $seen->activeSeat,
            // The one asked, with a Forecast or over the hand limit goes before the one whose turn it is.
            'seatToAct' => $seen->seatToAct(),
            'phase' => $seen->phase,
            'actionsLeft' => $seen->actionsLeft,
            'turns' => $turns,
            'pieces' => (object) $seen->pieces, // An object also when it is empty.
            'fevers' => $seen->fevers,
            'cured' => $seen->cured,
            'stations' => $seen->stations,
            'outbreaks' => $seen->outbreaks,
            'infectionStep' => $seen->infectionStep,
            'infectionRate' => $seen->infectionRate(),
            'infectionCardsLeft' => $seen->infectionCardsLeft,
            'epidemicsLeft' => $seen->epidemicsLeft,
            'isStationFlightUsed' => $seen->isStationFlightUsed,
            'playerDiscard' => $seen->playerDiscard,
            'infectionDiscard' => $seen->infectionDiscard,
            'playerDeckCount' => count($seen->playerDeck),
            'infectionDeckCount' => count($seen->infectionDeck),
            'quietNights' => $seen->quietNights,
            'question' => $seen->question?->toArray(),
            'forecast' => $seen->forecastSeat === null ? null : array_slice($seen->infectionDeck, 0, Rules::CARDS_IN_FORECAST),
            'loss' => $seen->loss,
            // From the real position, as PlayAction reads the list.
            'legalActions' => array_map(
                fn (Action $action) => self::action($action, $action instanceof Move ? $engine->cardFor($position, $seat, $action) : null),
                $actions,
            ),
            // What has used an action this turn, for the seat that has it.
            'taken' => array_map(self::event(...), TakenActions::among($turnEvents)),
            'events' => array_map(self::event(...), [...$events]),
        ];
    }

    /**
     * @param  array<int, BotLevel>  $bots
     * @return array<string, mixed>
     */
    private function roomFields(MatchState $match, GameSeat $own, Engine $engine, array $bots): array
    {
        $holders = $match->holders($engine, $bots);

        return [
            'channel' => GameChanged::channel($this->id, $this->board_game_key)->name,
            'serverTime' => now(),
            // Its end is null while a bot is to act and when the match is over.
            'clock' => $match->clock === null ? null : [
                'seat' => $match->clock->waiting->seat,
                'kind' => $match->clock->waiting->kind,
                'endsAt' => $match->clock->endsAt,
            ],
            'holders' => $holders,
            'canWait' => in_array($own->seat, $holders, true) && ! in_array($own->seat, $match->waits, true),
            'forecastDraft' => $match->forecastDraft,
            'missedTurns' => $own->missed_turns,
            // Whose change the page sees cannot be told from the version alone.
            'actedVersion' => $own->acted_version,
            'hasPassed' => in_array($own->seat, $match->passes, true),
            'botTurn' => $match->position->isOver() ? null : $match->botTurn,
        ];
    }

    /**
     * @return array{sequence: int, type: string, data: array<string, mixed>}
     */
    private static function event(GameEvent $event): array
    {
        return ['sequence' => $event->sequence, 'type' => $event->type, 'data' => $event->public];
    }

    /**
     * @param  string|null  $cost  The city card that a move takes, which not every way names itself.
     * @return array<string, mixed>
     */
    private static function action(Action $action, ?string $cost): array
    {
        return match (true) {
            // The page sends the order. The cards are in "forecast".
            $action instanceof OrderForecast => ['kind' => 'order_forecast'],
            $action instanceof Move => ['kind' => 'move', 'way' => $action->kind, 'cityId' => $action->cityId, 'pawn' => $action->pawn, 'card' => $action->card, 'cost' => $cost],
            default => ['kind' => Str::snake(class_basename($action)), ...get_object_vars($action)],
        };
    }
}
