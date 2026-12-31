<?php

namespace App\Models;

use App\Games\GameRegistry;
use Database\Factories\BoardGameFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * A board-game title of the catalog, a stored copy of its manifest that `games:sync` writes. Rows are never deleted.
 *
 * @property int $id
 * @property string $key
 * @property string $slug
 * @property string $name
 * @property string $description The English source sentence, translated where it is shown.
 * @property string $version
 * @property bool $is_beta Whether the game is not released yet. A copy: access and the lobby read the manifest.
 * @property Carbon|null $retired_at When the key left the registry.
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['key', 'slug', 'name', 'description', 'version', 'is_beta', 'retired_at'])]
class BoardGame extends Model
{
    /** @use HasFactory<BoardGameFactory> */
    use HasFactory;

    /**
     * The active games that the user, or a guest, may see. The manifests decide, never the stored is_beta.
     *
     * @param  Builder<BoardGame>  $query
     */
    #[Scope]
    protected function visibleTo(Builder $query, ?User $user): void
    {
        $query->whereNull('retired_at')->whereIn('key', app(GameRegistry::class)->visibleKeys($user));
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_beta' => 'boolean',
            'retired_at' => 'datetime',
        ];
    }
}
