<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Enums\BotLevel;
use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Engine;
use App\Games\FourFevers\GuidedMatch;
use App\Games\FourFevers\Http\MatchPage;
use App\Games\FourFevers\Http\Resources\MatchResource;
use App\Games\FourFevers\State\GameState;
use App\Http\Controllers\Controller;
use App\Models\GameEvent;
use Inertia\Inertia;
use Inertia\Response;
use LogicException;

class GuideController extends Controller
{
    /**
     * Show the short rules, with their numbers from the game.
     */
    public function show(): Response
    {
        return Inertia::render('four-fevers/pages/how-to-play', [
            'rules' => MatchPage::rules(),
            'difficulties' => Difficulty::options(),
        ]);
    }

    /**
     * Show the guided match. Every position is played by the engine here and sent at once, so the page asks for nothing
     * and nothing is stored.
     */
    public function match(GuidedMatch $guide, Engine $engine, MatchPage $page): Response
    {
        $position = $guide->start();
        $version = 1;
        $sequence = 0;
        // Each seat has had one turn.
        $turns = count($position->seats) + 1;
        $turnEvents = $steps = [];
        $start = $this->position($engine, $position, $version, $turns, $turnEvents, []);

        foreach ($guide->play() as ['action' => $action, 'transitions' => $transitions]) {
            // Null is "Next" on the page, so an action that is not there must never become one.
            $place = $action === null ? null : array_find_key(
                $engine->personActions($position, GuidedMatch::PERSON),
                fn (Action $legal) => Engine::isSame($legal, $action),
            ) ?? throw new LogicException("The person cannot do step {$version} of the guide.");
            $events = [];

            foreach (array_merge(...array_column($transitions, 'events')) as $event) {
                // Never saved. The resource reads the events of a match as the database gives them.
                $events[] = $shown = new GameEvent(['sequence' => ++$sequence, 'type' => $event->type, 'public' => $event->data]);

                if ($event->type === 'turn_started') {
                    $turns++;
                    $turnEvents = [];
                } else {
                    $turnEvents[] = $shown;
                }
            }

            $position = array_last($transitions)->state;
            $steps[] = ['action' => $place, 'position' => $this->position($engine, $position, ++$version, $turns, $turnEvents, $events)];
        }

        return Inertia::render('four-fevers/pages/guide', [
            'guide' => ['start' => $start, 'steps' => $steps],
            ...$page->props($position->difficulty),
        ]);
    }

    /**
     * @param  list<GameEvent>  $turnEvents
     * @param  list<GameEvent>  $events
     * @return array<string, mixed>
     */
    private function position(Engine $engine, GameState $position, int $version, int $turns, array $turnEvents, array $events): array
    {
        return MatchResource::fields(
            $engine,
            $position,
            id: 'guide',
            version: $version,
            status: GameStatus::Playing,
            seat: GuidedMatch::PERSON,
            people: [
                ['name' => __('You'), 'avatar' => null, 'botLevel' => null],
                ['name' => 'Anna', 'avatar' => null, 'botLevel' => BotLevel::Easy],
                ['name' => 'Erik', 'avatar' => null, 'botLevel' => BotLevel::Easy],
            ],
            actions: $engine->personActions($position, GuidedMatch::PERSON),
            turns: $turns,
            turnEvents: $turnEvents,
            events: $events,
        );
    }
}
