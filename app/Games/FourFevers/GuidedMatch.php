<?php

namespace App\Games\FourFevers;

use App\Games\FourFevers\Actions\Action;
use App\Games\FourFevers\Actions\Answer;
use App\Games\FourFevers\Actions\FindCure;
use App\Games\FourFevers\Actions\GoOn;
use App\Games\FourFevers\Actions\Move;
use App\Games\FourFevers\Actions\Pass;
use App\Games\FourFevers\Actions\ShareKnowledge;
use App\Games\FourFevers\Actions\Treat;
use App\Games\FourFevers\State\GameState;
use Illuminate\Filesystem\Filesystem;

/**
 * The short match of the guide: a fixed position and fixed moves for the person (seat 0) and two bots, played by the
 * real engine. Nothing is stored.
 */
final readonly class GuidedMatch
{
    public const int PERSON = 0;

    /** A file, since no code but Roles names a role. */
    private const string START = __DIR__.'/../../../resources/games/four-fevers/guide.json';

    public function __construct(private Engine $engine) {}

    /**
     * Get the position after one turn each and one epidemic, which lets Havana come up again while it is full. The one
     * piece in Prague keeps Glass from being eradicated when it is cured.
     */
    public function start(): GameState
    {
        return GameState::fromArray((new Filesystem)->json(self::START, JSON_THROW_ON_ERROR));
    }

    /**
     * Play the script from the start.
     *
     * @return list<array{action: Action|null, transitions: non-empty-list<Transition>}> The person's action, or null when they only read, with every transition up to the next step.
     *
     * @throws IllegalAction When the engine no longer allows a scripted action.
     */
    public function play(): array
    {
        $position = $this->start();
        $steps = [];

        foreach ($this->script() as $actions) {
            $transitions = [];

            foreach ($actions as [$seat, $action]) {
                $transitions[] = $transition = $this->engine->apply($position, $seat, $action);
                $position = $transition->state;
            }

            [$seat, $action] = $actions[0];
            $steps[] = ['action' => $seat === self::PERSON ? $action : null, 'transitions' => $transitions];
        }

        return $steps;
    }

    /**
     * @return list<non-empty-list<array{int, Action}>> The seat and its action, in order, for each step.
     */
    private function script(): array
    {
        $drawAndSpread = fn (int $seat): array => array_fill(0, 4, [$seat, new GoOn]);

        return [
            [[self::PERSON, new Move(MoveKind::DriveOrFerry, 'rotterdam')]],
            [[self::PERSON, new Treat(Fever::Glass)]],
            [[self::PERSON, new Move(MoveKind::DriveOrFerry, 'goteborg')]],
            [[self::PERSON, new ShareKnowledge('goteborg', giver: 1, receiver: self::PERSON)], [1, new Answer(true)]],
            ...array_map(fn (array $action) => [$action], $drawAndSpread(self::PERSON)),
            // The person reads about the outbreak before the bots go on.
            [
                [1, new Move(MoveKind::DriveOrFerry, 'helsinki')],
                [1, new Pass],
                ...$drawAndSpread(1),
                [2, new Move(MoveKind::DriveOrFerry, 'rotterdam')],
                [2, new Treat(Fever::Glass)],
                [2, new Pass],
                ...$drawAndSpread(2),
            ],
            [[self::PERSON, new FindCure(Fever::Glass, ['prague', 'porto', 'riga', 'goteborg'])]],
        ];
    }
}
