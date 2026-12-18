<?php

namespace Tests\Fixtures\Games;

use App\Games\Contracts\MatchRules;
use RuntimeException;

/**
 * A manifest that reads fine but throws when asked for its rules.
 */
class ThrowingRulesGame extends ConfigurableGame
{
    public function rules(): MatchRules
    {
        throw new RuntimeException('The rules are not ready.');
    }
}
