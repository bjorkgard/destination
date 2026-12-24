<?php

namespace App\Avatars;

use App\Games\GameRegistry;
use App\Models\User;
use Illuminate\Support\Facades\Lang;

/**
 * The avatars a person may pick and see: the platform's own and those of the games they may see. The page finds the
 * picture of each by its key (avatar-art.ts). Without one, the first letter of the handle stands in.
 */
class Avatars
{
    /** The platform's own avatars in the order of the picker, by permanent key, with their English labels. */
    public const array GENERAL = [
        'general/meeple' => 'Meeple',
        'general/pawn' => 'Pawn',
        'general/die' => 'Die',
        'general/playing-card' => 'Playing card',
        'general/domino' => 'Domino',
        'general/hourglass' => 'Hourglass',
        'general/knight' => 'Knight',
        'general/rook' => 'Rook',
        'general/crown' => 'Crown',
        'general/coin' => 'Coin',
        'general/house' => 'House',
        'general/ship' => 'Ship',
    ];

    public function __construct(private GameRegistry $registry) {}

    /**
     * Get every avatar that the user, or a guest, may pick, in the order of the picker. The Swedish labels are in
     * lang/sv/avatars.php.
     *
     * @return list<array{value: string, label: string}>
     */
    public function options(?User $user): array
    {
        $options = [];

        foreach ($this->visibleTo($user) as $key => $english) {
            $line = "avatars.{$key}";
            $options[] = ['value' => $key, 'label' => Lang::has($line, fallback: false) ? Lang::string($line) : $english];
        }

        return $options;
    }

    /**
     * Get the key of a player's avatar as the viewer, or a guest, may see it. Null for an avatar that is retired or
     * unknown, and for one of a game the viewer may not see, because its key names the game.
     */
    public function shownTo(?string $key, ?User $viewer): ?string
    {
        return $key !== null && isset($this->visibleTo($viewer)[$key]) ? $key : null;
    }

    /**
     * Get the English labels, by key, of the general avatars and those of the games that the user, or a guest, may see.
     *
     * @return array<string, string>
     */
    private function visibleTo(?User $user): array
    {
        return self::GENERAL + $this->registry->avatars($user);
    }
}
