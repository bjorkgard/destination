<?php

namespace App\Models;

use App\Enums\Role;
use Carbon\CarbonImmutable;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Fortify\Contracts\PasskeyUser;
use Laravel\Fortify\PasskeyAuthenticatable;
use Laravel\Fortify\TwoFactorAuthenticatable;

/**
 * @property int $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property string|null $two_factor_secret
 * @property string|null $two_factor_recovery_codes
 * @property Carbon|null $two_factor_confirmed_at
 * @property string|null $remember_token
 * @property string|null $handle As the player typed it. Setting it sets the key too. Null for an account from before handles.
 * @property string|null $handle_key The handle in lower case, which tells handles apart.
 * @property string|null $avatar A namespaced key. It can be retired or of a hidden game, so others get it through Avatars::shownTo().
 * @property bool $profile_is_public
 * @property CarbonImmutable|null $handle_changed_at When the handle was last changed. Null while it is the first one.
 * @property string|null $locale The language the player chose, "sv" or "en". Null until they choose.
 * @property Role $role Not fillable: only users:make-admin changes it.
 * @property bool $has_beta_access Whether the user sees and plays beta games. Not fillable.
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 * @property-read Collection<int, GameSeat> $seats
 * @property-read Collection<int, GameSeat> $declinedGuestSeats
 */
#[Fillable(['name', 'email', 'password', 'handle', 'avatar'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token', 'has_beta_access'])]
class User extends Authenticatable implements HasLocalePreference, MustVerifyEmail, PasskeyUser
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable, PasskeyAuthenticatable, TwoFactorAuthenticatable;

    public const int HANDLE_CHANGE_DAYS = 30;

    /**
     * The model's default values for attributes, as in the database.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'profile_is_public' => false,
        'role' => 'player',
        'has_beta_access' => false,
    ];

    /**
     * @return HasMany<GameSeat, $this>
     */
    public function seats(): HasMany
    {
        return $this->hasMany(GameSeat::class);
    }

    /**
     * The guest seats of a browser that the player chose not to attach.
     *
     * @return BelongsToMany<GameSeat, $this>
     */
    public function declinedGuestSeats(): BelongsToMany
    {
        return $this->belongsToMany(GameSeat::class, 'declined_guest_seats');
    }

    /**
     * Get the day from which the handle may change again, or null when it may change now. The days are whole days, so the
     * change is allowed from the start of the day.
     */
    public function handleChangeableFrom(): ?CarbonImmutable
    {
        $from = $this->handle_changed_at?->startOfDay()->addDays(self::HANDLE_CHANGE_DAYS);

        return $from?->isFuture() ? $from : null;
    }

    /**
     * Get the language for mail to the player. Without a choice, mail goes out in the language of the request.
     */
    public function preferredLocale(): ?string
    {
        return $this->locale;
    }

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'profile_is_public' => 'boolean',
            'handle_changed_at' => 'datetime',
            'role' => Role::class,
            'has_beta_access' => 'boolean',
        ];
    }

    /**
     * @return Attribute<string|null, string|null>
     */
    protected function handle(): Attribute
    {
        return Attribute::make(
            set: fn (?string $value) => ['handle' => $value, 'handle_key' => $value === null ? null : Str::lower($value)],
        );
    }
}
