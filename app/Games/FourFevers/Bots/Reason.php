<?php

namespace App\Games\FourFevers\Bots;

use App\Games\FourFevers\Fever;

/**
 * Why a bot chose an action, for the page to put into words.
 */
final readonly class Reason
{
    /**
     * @param  string|null  $cityId  The city in danger. Null when it is not about one city.
     * @param  Fever|null  $fever  The fever that a cure is for.
     */
    public function __construct(
        public ReasonKind $kind,
        public ?string $cityId = null,
        public ?Fever $fever = null,
    ) {}

    /**
     * @return array{kind: string, cityId?: string, fever?: string}
     */
    public function toArray(): array
    {
        return array_filter(['kind' => $this->kind->value, 'cityId' => $this->cityId, 'fever' => $this->fever?->value]);
    }
}
