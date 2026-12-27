<?php

namespace App\Games\Contracts;

/**
 * What a manifest also implements when the whole team of its game shares the result. Every seat, bots too, gets
 * placement 1 on a win and 2 on a loss, and `score` is null.
 */
interface SharesResult {}
