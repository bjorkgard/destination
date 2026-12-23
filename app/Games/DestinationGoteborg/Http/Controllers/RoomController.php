<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\Actions\CreateRoom;
use App\Games\DestinationGoteborg\Actions\StartRoom;
use App\Games\DestinationGoteborg\Http\Requests\StoreRoomRequest;
use App\Games\DestinationGoteborg\Http\Resources\RoomResource;
use App\Games\DestinationGoteborg\Rules;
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
    private const array SUGGESTED_NAMES = ['Captain', 'Conductor', 'Cyclist', 'Driver', 'Harbour', 'Passenger', 'Sailor', 'Seagull'];

    /**
     * Show the page where a room is created or found.
     */
    public function create(): Response
    {
        return Inertia::render('destination-goteborg/pages/rooms/create', ['suggestedName' => $this->suggestedName()]);
    }

    /**
     * Create a room with this guest, or the player who is logged in, as its host.
     */
    public function store(StoreRoomRequest $request, CreateRoom $createRoom): RedirectResponse
    {
        return to_route('destination-goteborg.rooms.show', $createRoom->handle($request->validated('name'), IdentifyGuest::hash($request), $request->user()));
    }

    /**
     * Show the lobby to those in the room, and to others the way in or why there is none.
     */
    public function show(Request $request, Game $room): Response|RedirectResponse
    {
        if (Gate::allows('play', $room)) {
            return to_route('destination-goteborg.matches.show', $room);
        }

        $status = match (true) {
            $room->status !== GameStatus::Lobby => 'started',
            ! $room->isOpenRoom() => 'expired',
            $room->seatOf(IdentifyGuest::hash($request), $request->user()) !== null => 'lobby',
            $room->seats->count() === Rules::MAX_SEATS => 'full',
            default => 'open',
        };

        return Inertia::render('destination-goteborg/pages/rooms/show', [
            'code' => $room->code,
            'status' => $status,
            'room' => in_array($status, ['lobby', 'open'], true) ? RoomResource::make($room) : null,
            'suggestedName' => $status === 'open' ? $this->suggestedName($room) : null,
            'seatLimits' => self::seatLimits(),
        ]);
    }

    /**
     * Answer a code that no room has.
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
        return $request->routeIs('destination-goteborg.rooms.show') ? self::closed($request, 'limited', HttpResponse::HTTP_TOO_MANY_REQUESTS) : null;
    }

    /**
     * The room page for a code without a room to show. It runs before the middleware for the
     * language and for Inertia, so it does the work of both itself.
     */
    private static function closed(Request $request, string $status, int $httpStatus): HttpResponse
    {
        app()->setLocale(HandleLocale::resolve($request));

        return app(HandleInertiaRequests::class)->handle($request, fn () => Inertia::render('destination-goteborg/pages/rooms/show', [
            'code' => $request->route('room'),
            'status' => $status,
            'room' => null,
            'suggestedName' => null,
            'seatLimits' => self::seatLimits(),
        ])->toResponse($request)->setStatusCode($httpStatus));
    }

    /**
     * @return array{min: int, max: int}
     */
    private static function seatLimits(): array
    {
        return ['min' => Rules::MIN_SEATS, 'max' => Rules::MAX_SEATS];
    }

    /**
     * Start the game for everyone in the room.
     */
    public function start(Game $room, StartRoom $startRoom): RedirectResponse
    {
        $startRoom->handle($room);

        // That page knows what to show if the room could not be started.
        return to_route('destination-goteborg.rooms.show', $room);
    }

    private function suggestedName(?Game $room = null): string
    {
        do {
            $name = Arr::random(self::SUGGESTED_NAMES).' '.random_int(10, 99);
        } while ($room?->hasName($name));

        return $name;
    }
}
