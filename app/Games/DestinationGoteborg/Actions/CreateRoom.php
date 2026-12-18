<?php

namespace App\Games\DestinationGoteborg\Actions;

use App\Enums\GameStatus;
use App\Games\DestinationGoteborg\DestinationGoteborg;
use App\Games\DestinationGoteborg\Map\GameMap;
use App\Models\Game;
use App\Models\GameSeat;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Random\Randomizer;

final readonly class CreateRoom
{
    /** Without 0, O, 1, I and L, which are easily mistaken for each other. */
    private const string CODE_CHARACTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const int CODE_LENGTH = 6;

    public function __construct(
        private GameMap $map,
        private DestinationGoteborg $manifest,
    ) {}

    /**
     * Create a room with one person in it, who is the host. A player who is logged in sits there under the handle.
     */
    public function handle(?string $name, string $guestHash, ?User $user): Game
    {
        return DB::transaction(function () use ($name, $guestHash, $user) {
            $room = Game::query()->create([
                'board_game_key' => $this->manifest->key(),
                'code' => $this->unusedCode(),
                'status' => GameStatus::Lobby,
                'map_version' => $this->map->version,
                'version' => 1,
            ]);
            $room->seats()->create([
                'seat' => 0,
                'name' => $user->handle ?? $name,
                ...GameSeat::ownerColumns($guestHash, $user),
                'is_host' => true,
                'joined_at' => now(),
            ]);

            return $room;
        });
    }

    private function unusedCode(): string
    {
        do {
            $code = (new Randomizer)->getBytesFromString(self::CODE_CHARACTERS, self::CODE_LENGTH);
        } while (Game::query()->where('code', $code)->exists());

        return $code;
    }
}
