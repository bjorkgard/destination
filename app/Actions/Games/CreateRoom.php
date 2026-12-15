<?php

namespace App\Actions\Games;

use App\Enums\GameStatus;
use App\Game\Map\GameMap;
use App\Models\Game;
use Illuminate\Support\Facades\DB;
use Random\Randomizer;

final readonly class CreateRoom
{
    /** Without 0, O, 1, I and L, which are easily mistaken for each other. */
    private const string CODE_CHARACTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

    private const int CODE_LENGTH = 6;

    public function __construct(private GameMap $map) {}

    /**
     * Create a room with one person in it, who is the host.
     */
    public function handle(string $name, string $guestHash): Game
    {
        return DB::transaction(function () use ($name, $guestHash) {
            $room = Game::query()->create([
                'code' => $this->unusedCode(),
                'status' => GameStatus::Lobby,
                'map_version' => $this->map->version,
                'version' => 1,
            ]);
            $room->seats()->create([
                'seat' => 0,
                'name' => $name,
                'guest_hash' => $guestHash,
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
