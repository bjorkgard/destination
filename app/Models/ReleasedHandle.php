<?php

namespace App\Models;

use Database\Factories\ReleasedHandleFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * A handle that someone has given up. Nobody may take it again, so only a keyed hash of it is kept.
 *
 * @property int $id
 * @property string $key
 * @property int|null $user_id The former owner while the account exists.
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
#[Fillable(['key', 'user_id'])]
class ReleasedHandle extends Model
{
    /** @use HasFactory<ReleasedHandleFactory> */
    use HasFactory;

    /**
     * Get the key of a handle however it is written.
     */
    public static function keyFor(string $handle): string
    {
        $secret = (string) config('players.handle_hash_key');

        if ($secret === '') {
            throw new RuntimeException('HANDLE_HASH_KEY is not set.');
        }

        return hash_hmac('sha256', Str::lower($handle), $secret);
    }
}
