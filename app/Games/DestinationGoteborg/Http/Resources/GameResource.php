<?php

namespace App\Games\DestinationGoteborg\Http\Resources;

use App\Avatars\Avatars;
use App\Events\GameChanged;
use App\Games\DestinationGoteborg\Actions\Action;
use App\Games\DestinationGoteborg\Actions\ClaimRoute;
use App\Games\DestinationGoteborg\Actions\DrawBlind;
use App\Games\DestinationGoteborg\Actions\DrawFaceUp;
use App\Games\DestinationGoteborg\Actions\DrawTrips;
use App\Games\DestinationGoteborg\Actions\KeepTrips;
use App\Games\DestinationGoteborg\Actions\Pass;
use App\Games\DestinationGoteborg\Actions\PlanFlight;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\MatchState;
use App\Games\DestinationGoteborg\Phase;
use App\Games\DestinationGoteborg\Scoring\FinalScore;
use App\Games\DestinationGoteborg\Scoring\TripCompletion;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\State\SeatState;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameEvent;
use App\Models\GameSeat;
use App\Models\SharedFlight;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use LogicException;

/**
 * A started game as the guest who asks may see it from their seat. Only the fields listed here are sent. The events are
 * those after the version in the query parameter "since", or else those from the guest's own last move on.
 *
 * @mixin Game
 */
class GameResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $map = app(GameMap::class);
        $state = MatchState::of($this->resource);
        $own = $this->seatOf(IdentifyGuest::hash($request), $request->user()) ?? abort(404);
        $since = $request->query('since') === null ? $own->acted_version : min($request->integer('since'), $this->version);
        $avatars = app(Avatars::class);
        $this->seats->loadMissing('user:id,avatar');
        $results = $state->phase === Phase::Finished ? FinalScore::for($map, $state) : null;

        return [
            'id' => $this->id,
            'channel' => GameChanged::channel($this->id, $this->board_game_key)->name,
            'isRoom' => $this->isRoom(),
            'version' => $this->version,
            'status' => $this->status,
            'deadline' => $this->deadline_at,
            'serverTime' => now(),
            'missedTurns' => $own->missed_turns,
            'isAccountSeat' => $own->user_id !== null,
            'view' => SeatView::for($map, $state, $own->seat),
            'seats' => $this->seats->map(fn (GameSeat $seat) => [
                'name' => $seat->is($own) ? __('You') : $seat->name,
                'avatar' => $avatars->shownTo($seat->user?->avatar, $request->user()),
                'botLevel' => $seat->bot_level,
                'heldByBot' => $seat->held_by_bot,
                'left' => $seat->left_at !== null,
            ])->all(),
            'legalActions' => MatchState::isBotsTurn($this->resource)
                ? []
                : array_map(self::action(...), app(Engine::class)->legalActions($state, $own->seat)),
            'completedTripIds' => $results === null
                ? self::completedTripIds($map, $state->seats[$own->seat])
                : array_merge(...array_column($results, 'completedTripIds')),
            'events' => $this->events()
                ->where('version', '>', $since)
                ->where('version', '<=', $this->version) // The game may have moved on since it was loaded.
                ->orderBy('sequence')
                ->get()
                ->map(fn (GameEvent $event) => [
                    'sequence' => $event->sequence,
                    'type' => $event->type,
                    'data' => [...$event->public, ...$event->private[$own->seat] ?? []],
                ])->all(),
            'results' => $results,
            'flight' => $results === null ? null : app(PlanFlight::class)->handle($own),
            // Only a player's seat can have a link.
            'flightToken' => $results === null || $own->user_id === null
                ? null
                : SharedFlight::query()->where('game_seat_id', $own->id)->value('token'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function action(Action $action): array
    {
        return match (true) {
            $action instanceof KeepTrips => ['kind' => 'keep_trips', 'tripIds' => $action->tripIds],
            $action instanceof DrawFaceUp => ['kind' => 'draw_face_up', 'index' => $action->index],
            $action instanceof DrawBlind => ['kind' => 'draw_blind'],
            $action instanceof ClaimRoute => [
                'kind' => 'claim_route',
                'routeId' => $action->routeId,
                'type' => $action->type,
                'taxis' => $action->taxis,
            ],
            $action instanceof DrawTrips => ['kind' => 'draw_trips'],
            $action instanceof Pass => ['kind' => 'pass'],
            default => throw new LogicException('Unhandled action '.$action::class.'.'),
        };
    }

    /**
     * @return list<string>
     */
    public static function completedTripIds(GameMap $map, SeatState $seat): array
    {
        $routes = array_map(fn (ClaimRoute $claim) => $map->route($claim->routeId), $seat->claims);

        return array_values(array_filter(
            $seat->trips,
            fn (string $tripId) => TripCompletion::isComplete($map->trip($tripId), $routes),
        ));
    }
}
