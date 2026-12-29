<?php

namespace App\Games\FourFevers\Http\Resources;

use App\Avatars\Avatars;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\OrderForecast;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\MatchState;
use App\Games\FourFevers\Rules;
use App\Games\FourFevers\TakenActions;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameEvent;
use App\Models\GameSeat;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Str;

/**
 * A match as the person who asks may see it. Only the fields listed here are sent, from the position without its secrets.
 * The events are those after the version in the query parameter "since", or else those from the person's own last move on.
 *
 * @mixin Game
 */
class MatchResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $match = MatchState::of($this->resource);
        $position = $match->position;
        $seen = $position->withoutSecrets();
        $own = $this->seatOf(IdentifyGuest::hash($request), $request->user()) ?? abort(404);
        $since = $request->query('since') === null ? $own->acted_version : min($request->integer('since'), $this->version);
        $avatars = app(Avatars::class);
        $engine = app(Engine::class);
        $this->seats->loadMissing('user:id,avatar');
        // The match may have moved on since it was loaded.
        $events = fn (): HasMany => $this->events()->where('version', '<=', $this->version)->orderBy('sequence');
        // The event numbers where a turn started. The first turn has no event of its own.
        $turnStarts = $events()->where('type', 'turn_started')->pluck('sequence');

        return [
            'id' => $this->id,
            'version' => $this->version,
            'status' => $this->status,
            'difficulty' => $seen->difficulty,
            'seat' => $own->seat,
            'seats' => $this->seats->map(fn (GameSeat $seat) => [
                'name' => $seat->is($own) ? __('You') : $seat->name,
                'avatar' => $avatars->shownTo($seat->user?->avatar, $request->user()),
                'botLevel' => $seat->bot_level,
                'role' => $seen->seats[$seat->seat]->role,
                'cityId' => $seen->seats[$seat->seat]->cityId,
                'cards' => $seen->seats[$seat->seat]->cards,
                'storedEvent' => $seen->seats[$seat->seat]->storedEvent,
            ])->all(),
            'activeSeat' => $seen->activeSeat,
            // The one asked, with a Forecast or over the hand limit goes before the one whose turn it is.
            'seatToAct' => $seen->seatToAct(),
            'phase' => $seen->phase,
            'actionsLeft' => $seen->actionsLeft,
            'turns' => 1 + $turnStarts->count(),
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
                fn (Action $action) => self::action($action, $action instanceof Move ? $engine->cardFor($position, $own->seat, $action) : null),
                $match->personActions($engine, $own->seat),
            ),
            // What has used an action this turn, for the seat that has it.
            'taken' => array_map(self::event(...), TakenActions::among($events()->where('sequence', '>', $turnStarts->last() ?? 0)->get())),
            'events' => $events()->where('version', '>', $since)->get()->map(self::event(...))->all(),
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
