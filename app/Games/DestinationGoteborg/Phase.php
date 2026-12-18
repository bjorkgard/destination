<?php

namespace App\Games\DestinationGoteborg;

enum Phase: string
{
    case StartingTrips = 'starting_trips';
    case ChooseAction = 'choose_action';
    case ChooseSecondCard = 'choose_second_card';
    case ChooseTrips = 'choose_trips';
    case Finished = 'finished';
}
