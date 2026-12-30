<?php

namespace App\Games\FourFevers\Http\Controllers;

use App\Enums\GameStatus;
use App\Games\FourFevers\Actions\CreateRoom;
use App\Games\FourFevers\Actions\SetDifficulty;
use App\Games\FourFevers\Actions\StartRoom;
use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Http\Requests\StoreRoomRequest;
use App\Games\FourFevers\Http\Requests\UpdateRoomRequest;
use App\Games\FourFevers\Http\Resources\RoomResource;
use App\Games\FourFevers\Rules;
use App\Http\Contracts\AnswersLimitedVisits;
use App\Http\Controllers\Controller;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\HandleLocale;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as HttpResponse;

class RoomController extends Controller implements AnswersLimitedVisits
{
    /** No entry is a role's name, so nobody mistakes a name for a role. */
    private const array SUGGESTED_NAMES = ['Courier', 'Doctor', 'Explorer', 'Helper', 'Navigator', 'Nurse', 'Pilot', 'Traveller'];

    /**
     * Show the page where a room is created or found.
     */
    public function create(): Response
    {
        return Inertia::render('four-fevers/pages/rooms/create', ['suggestedName' => $this->suggestedName()]);
    }

    /**
     * Create a room with this guest, or the player who is logged in, as its host.
     */
    public function store(StoreRoomRequest $request, CreateRoom $createRoom): RedirectResponse
    {
        return to_route('four-fevers.rooms.show', $createRoom->handle($request->validated('name'), IdentifyGuest::hash($request), $request->user()));
    }

    /**
     * Show the lobby to those in the room, and to others the way in or why there is none. The same link leads those who
     * play, or have left their seat to a bot, to the match.
     */
    public function show(Request $request, Game $room): Response|RedirectResponse
    {
        if (Gate::allows('play', $room)) {
            return to_route('four-fevers.matches.show', $room);
        }

        $status = match (true) {
            $room->status !== GameStatus::Lobby => 'started',
            ! $room->isOpenRoom() => 'expired',
            $room->seatOf(IdentifyGuest::hash($request), $request->user()) !== null => 'lobby',
            $room->seats->count() === Rules::MAX_SEATS => 'full',
            default => 'open',
        };

        return self::page(
            $room->code,
            $status,
            in_array($status, ['lobby', 'open'], true) ? RoomResource::make($room) : null,
            $status === 'open' ? $this->suggestedName($room) : null,
        );
    }

    /**
     * Set the difficulty of the match that the room will start.
     */
    public function update(UpdateRoomRequest $request, Game $room, SetDifficulty $setDifficulty): RedirectResponse
    {
        $setDifficulty->handle($room, $request->difficulty());

        return to_route('four-fevers.rooms.show', $room);
    }

    /**
     * Start the match for everyone in the room.
     */
    public function start(Game $room, StartRoom $startRoom): RedirectResponse
    {
        $startRoom->handle($room);

        // That page knows what to show if the room could not be started.
        return to_route('four-fevers.rooms.show', $room);
    }

    /**
     * Answer a code that no room of the game has.
     */
    public static function unknown(Request $request): HttpResponse
    {
        return self::closed($request, 'unknown', HttpResponse::HTTP_NOT_FOUND);
    }

    /**
     * Answer a visit to a room that the limit for wrong codes stopped. Every other limited route keeps the usual 429.
     */
    public function limited(Request $request): ?HttpResponse
    {
        return $request->routeIs('four-fevers.rooms.show') ? self::closed($request, 'limited', HttpResponse::HTTP_TOO_MANY_REQUESTS) : null;
    }

    /**
     * The room page for a code without a room to show. It runs before the middleware for the
     * language and for Inertia, so it does the work of both itself.
     */
    private static function closed(Request $request, string $status, int $httpStatus): HttpResponse
    {
        app()->setLocale(HandleLocale::resolve($request));

        return app(HandleInertiaRequests::class)->handle(
            $request,
            fn () => self::page($request->route('room'), $status)->toResponse($request)->setStatusCode($httpStatus),
        );
    }

    private static function page(string $code, string $status, ?RoomResource $room = null, ?string $suggestedName = null): Response
    {
        return Inertia::render('four-fevers/pages/rooms/show', [
            'code' => $code,
            'status' => $status,
            'room' => $room,
            'suggestedName' => $suggestedName,
            'seatLimits' => ['min' => Rules::MIN_SEATS, 'max' => Rules::MAX_SEATS],
            'difficulties' => Difficulty::options(),
        ]);
    }

    private function suggestedName(?Game $room = null): string
    {
        do {
            $name = Arr::random(self::SUGGESTED_NAMES).' '.random_int(10, 99);
        } while ($room?->hasName($name));

        return $name;
    }
}
