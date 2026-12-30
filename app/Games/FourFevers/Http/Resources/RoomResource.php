<?php

namespace App\Games\FourFevers\Http\Resources;

use App\Events\GameChanged;
use App\Http\Middleware\IdentifyGuest;
use App\Models\Game;
use App\Models\GameSeat;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * A room that has not started, as anyone with the code may see it. Only the fields listed here are sent.
 *
 * @mixin Game
 */
class RoomResource extends JsonResource
{
    public static $wrap = null;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $own = $this->seatOf(IdentifyGuest::hash($request), $request->user());

        return [
            'id' => $this->id,
            'channel' => GameChanged::channel($this->id, $this->board_game_key)->name,
            'version' => $this->version,
            'difficulty' => $this->state['difficulty'],
            'seats' => $this->seats->map(fn (GameSeat $seat) => [
                'id' => $seat->id,
                'name' => $seat->name,
                'botLevel' => $seat->bot_level,
                'isHost' => $seat->is_host,
                'isYou' => $seat->is($own),
            ])->all(),
        ];
    }
}
