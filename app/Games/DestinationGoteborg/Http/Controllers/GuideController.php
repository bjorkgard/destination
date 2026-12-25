<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Engine;
use App\Games\DestinationGoteborg\GameEvent;
use App\Games\DestinationGoteborg\GuidedGame;
use App\Games\DestinationGoteborg\Http\Resources\GameResource;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Games\DestinationGoteborg\Rules;
use App\Games\DestinationGoteborg\SeatView;
use App\Games\DestinationGoteborg\State\GameState;
use App\Http\Controllers\Controller;
use App\Http\PublicPage;
use Inertia\Inertia;
use Inertia\Response;

class GuideController extends Controller
{
    private const array BOT_NAMES = [1 => 'Anna', 2 => 'Erik'];

    /**
     * Show the guided game. Every position is played by the engine here and sent at once, as the person's seat sees it,
     * so the page asks for nothing and nothing is stored.
     */
    public function show(GuidedGame $guide, Engine $engine, GameMap $map): Response
    {
        $start = $guide->start();
        $version = 1;
        $sequence = 0;
        $waitsOn = $start->state;
        $moves = [];

        $startPosition = $this->position($engine, $map, $start->state, $version, $this->events($start->events, $sequence));

        foreach ($guide->play() as $step => $transitions) {
            $action = $guide->script()[$step][0][1];
            // Loose comparison, as the engine itself compares actions.
            $moves[$step]['action'] = array_find_key($engine->legalActions($waitsOn, GuidedGame::PERSON), fn ($legal) => $legal == $action);
            $sinceOwnMove = [];

            foreach ($transitions as $transition) {
                array_push($sinceOwnMove, ...$this->events($transition->events, $sequence));
                $moves[$step]['positions'][] = $this->position($engine, $map, $transition->state, ++$version, $sinceOwnMove);
                $waitsOn = $transition->state;
            }
        }

        return Inertia::render('destination-goteborg/pages/games/guide', [
            'guide' => ['start' => $startPosition, 'moves' => $moves],
            'map' => [
                'stations' => array_values($map->stations),
                'routes' => $map->playableRoutes(),
                'trips' => array_values($map->trips),
            ],
            'rules' => [
                'routePoints' => Rules::ROUTE_POINTS,
                'closedParallelSeats' => Rules::CLOSED_PARALLEL_SEATS,
                'longestRouteBonus' => Rules::LONGEST_ROUTE_BONUS,
                'lastRoundCars' => Rules::LAST_ROUND_CARS,
            ],
        ])->withViewData(['og' => PublicPage::og(__('How to play'))]);
    }

    /**
     * One position in the shape of GameResource, for the person's seat.
     *
     * @param  list<array<string, mixed>>  $events
     * @return array<string, mixed>
     */
    private function position(Engine $engine, GameMap $map, GameState $state, int $version, array $events): array
    {
        return [
            'id' => 'guide',
            'channel' => null,
            // As in a room, the bots' turns are shown one by one. The page knows the guide, and asks for no updates.
            'isRoom' => true,
            'version' => $version,
            'status' => GameStatus::Playing,
            'deadline' => null,
            'serverTime' => now(),
            'missedTurns' => 0,
            'isAccountSeat' => false,
            'view' => SeatView::for($map, $state, GuidedGame::PERSON),
            'seats' => array_map(fn (int $seat) => [
                'name' => self::BOT_NAMES[$seat] ?? __('You'),
                'avatar' => null,
                'botLevel' => isset(self::BOT_NAMES[$seat]) ? BotLevel::Easy : null,
                'heldByBot' => false,
                'left' => false,
            ], array_keys($state->seats)),
            'legalActions' => array_map(GameResource::action(...), $engine->legalActions($state, GuidedGame::PERSON)),
            'completedTripIds' => GameResource::completedTripIds($map, $state->seats[GuidedGame::PERSON]),
            'events' => $events,
            'results' => null,
            'flight' => null,
            'flightToken' => null,
        ];
    }

    /**
     * The events as the person's seat sees them, numbered on from the last one.
     *
     * @param  list<GameEvent>  $events
     * @return list<array<string, mixed>>
     */
    private function events(array $events, int &$sequence): array
    {
        $seen = [];

        foreach ($events as $event) {
            $seen[] = [
                'sequence' => ++$sequence,
                'type' => $event->type,
                'data' => [...$event->public, ...$event->private[GuidedGame::PERSON] ?? []],
            ];
        }

        return $seen;
    }
}
