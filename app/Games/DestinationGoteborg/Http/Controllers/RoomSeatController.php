<?php

namespace App\Games\DestinationGoteborg\Http\Controllers;

use App\Actions\Rooms\RemoveSeat;
use App\Enums\BotLevel;
use App\Games\DestinationGoteborg\Actions\AddBot;
use App\Games\DestinationGoteborg\Actions\JoinRoom;
use App\Games\DestinationGoteborg\Http\Requests\StoreRoomSeatRequest;
use App\Http\Controllers\Controller;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class RoomSeatController extends Controller
{
    /**
     * Give a seat to this guest or player, or to a bot when the host asks. The page of the room tells when there was none to give.
     */
    public function store(StoreRoomSeatRequest $request, Game $room, JoinRoom $joinRoom, AddBot $addBot): RedirectResponse
    {
        $bot = $request->enum('bot', BotLevel::class);

        if ($bot === null) {
            $joinRoom->handle($room, $request->validated('name'), IdentifyGuest::hash($request), $request->user());
        } else {
            $addBot->handle($room, $bot);
        }

        return to_route('destination-goteborg.rooms.show', $room);
    }

    /**
     * Leave the room, or remove someone from it. A seat that is already gone is no error, so a second press does no harm.
     * Whoever gave up a seat for good goes to the page for rooms. When the game started first, the seat is kept and the
     * room page leads on to the game.
     */
    public function destroy(Request $request, Game $room, string $seat, RemoveSeat $removeSeat): RedirectResponse
    {
        $removed = $room->seats->find($seat);

        if ($removed !== null) {
            Gate::authorize('removeSeat', [$room, $removed]);
            $removeSeat->handle($room, $removed);
        }

        return $removed?->isOf(IdentifyGuest::hash($request), $request->user()) && $room->seats()->whereKey($removed->id)->doesntExist()
            ? to_route('destination-goteborg.rooms.create')
            : to_route('destination-goteborg.rooms.show', $room);
    }
}
