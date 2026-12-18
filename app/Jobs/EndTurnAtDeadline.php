<?php

namespace App\Jobs;

/**
 * The class name of jobs queued before the move into the module; remove it next release. It relies on the parent's
 * public promoted properties, so a payload stored under this name still unserializes.
 */
class EndTurnAtDeadline extends \App\Games\DestinationGoteborg\Jobs\EndTurnAtDeadline {}
