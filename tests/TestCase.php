<?php

namespace Tests;

use App\Games\DestinationGoteborg\DestinationGoteborg;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Fortify\Features;
use Tests\Fixtures\Games\DestinationGoteborg\PublicDestinationGoteborg;

abstract class TestCase extends BaseTestCase
{
    /**
     * The suite plays Destination Göteborg as released. BetaTest takes the binding away again. It is made here, not in
     * setUp(), so that a test that makes the app a second time keeps it.
     */
    protected function refreshApplication(): void
    {
        parent::refreshApplication();

        $this->app->bind(DestinationGoteborg::class, PublicDestinationGoteborg::class);
    }

    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }
}
