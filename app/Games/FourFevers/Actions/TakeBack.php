<?php

namespace App\Games\FourFevers\Actions;

/**
 * Go back to the position before the last action of the turn (R13.7). The engine does not know it, see MatchState.
 */
final readonly class TakeBack implements Action {}
