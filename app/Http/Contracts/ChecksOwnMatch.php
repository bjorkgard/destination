<?php

namespace App\Http\Contracts;

/**
 * A module's check that a bound match is its own. The priority list in bootstrap/app.php runs such a middleware right
 * after route binding, so a match of another game is answered just like an unknown one.
 */
interface ChecksOwnMatch {}
