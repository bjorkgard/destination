<?php

namespace App\Enums;

/**
 * The pictures a player can be shown with. Until they are drawn, the first letter of the handle stands in.
 */
enum Avatar: string
{
    case HerringGull = 'herring-gull';
    case HarbourSeal = 'harbour-seal';
    case Crab = 'crab';
    case Shrimp = 'shrimp';
    case CinnamonBun = 'cinnamon-bun';
    case Umbrella = 'umbrella';
    case Crane = 'crane';
    case Lipstick = 'lipstick';
    case FishChurch = 'fish-church';
    case MasthuggChurch = 'masthugg-church';
    case AlvsborgBridge = 'alvsborg-bridge';
    case BarqueViking = 'barque-viking';

    public function label(): string
    {
        return match ($this) {
            self::HerringGull => __('Herring gull'),
            self::HarbourSeal => __('Harbour seal'),
            self::Crab => __('Saltholmen crab'),
            self::Shrimp => __('Shrimp'),
            self::CinnamonBun => __('Big cinnamon bun'),
            self::Umbrella => __('Umbrella in rain'),
            self::Crane => 'Eriksbergskranen',
            self::Lipstick => 'Läppstiftet',
            self::FishChurch => 'Feskekôrka',
            self::MasthuggChurch => 'Masthuggskyrkan',
            self::AlvsborgBridge => 'Älvsborgsbron',
            self::BarqueViking => 'Barken Viking',
        };
    }

    /**
     * Get every avatar in the order of the picker.
     *
     * @return list<array{value: string, label: string}>
     */
    public static function options(): array
    {
        return array_map(fn (self $avatar) => ['value' => $avatar->value, 'label' => $avatar->label()], self::cases());
    }
}
