<?php

namespace Tests\Fixtures\Games\TicTacToe\Http\Controllers;

use App\Http\Controllers\Controller;
use Inertia\Inertia;
use Inertia\Response;

class PlayController extends Controller
{
    /**
     * Show the first page of the game.
     */
    public function show(): Response
    {
        return Inertia::render('tic-tac-toe/pages/play');
    }
}
