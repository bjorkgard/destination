<?php

namespace App\Http\Resources;

use App\Game\Actions\Action;
use App\Game\Actions\ClaimRoute;
use App\Game\Actions\DrawBlind;
use App\Game\Actions\DrawFaceUp;
use App\Game\Actions\DrawTrips;
use App\Game\Actions\KeepTrips;
use App\Game\Actions\Pass;
use App\Game\Engine;
use App\Game\Map\GameMap;
use App\Game\Phase;
use App\Game\Scoring\FinalScore;
use App\Game\Scoring\TripCompletion;
use App\Game\SeatView;
use App\Game\State\SeatState;
use App\Models\Game;
use App\Models\GameEvent;
use App\Models\GameSeat;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use LogicException;

/**
 * A game as the person in it may see it. Only the fields listed here are sent.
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
        $state = $this->state;
        $results = $state->phase === Phase::Finished ? FinalScore::for($map, $state) : null;

        return [
            'id' => $this->id,
            'version' => $this->version,
            'view' => SeatView::for($map, $state, Game::PERSON_SEAT),
            'seats' => $this->seats->map(fn (GameSeat $seat) => ['name' => $seat->name, 'botLevel' => $seat->bot_level])->all(),
            'legalActions' => array_map($this->action(...), app(Engine::class)->legalActions($state, Game::PERSON_SEAT)),
            'completedTripIds' => $results === null
                ? $this->completedTripIds($map, $state->seats[Game::PERSON_SEAT])
                : array_merge(...array_column($results, 'completedTripIds')),
            'events' => $this->events()->where('version', $this->version)->orderBy('sequence')->get()->map(fn (GameEvent $event) => [
                'sequence' => $event->sequence,
                'type' => $event->type,
                'data' => [...$event->public, ...$event->private[Game::PERSON_SEAT] ?? []],
            ])->all(),
            'results' => $results,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function action(Action $action): array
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
    private function completedTripIds(GameMap $map, SeatState $seat): array
    {
        $routes = array_map(fn (ClaimRoute $claim) => $map->route($claim->routeId), $seat->claims);

        return array_values(array_filter(
            $seat->trips,
            fn (string $tripId) => TripCompletion::isComplete($map->trip($tripId), $routes),
        ));
    }
}
