<?php

namespace App\Game;

enum Phase: string
{
    case StartingTrips = 'starting_trips';
    case ChooseAction = 'choose_action';
    case ChooseSecondCard = 'choose_second_card';
    case ChooseTrips = 'choose_trips';
    case Finished = 'finished';
}
