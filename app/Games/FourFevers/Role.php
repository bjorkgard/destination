<?php

namespace App\Games\FourFevers;

enum Role: string
{
    case ContingencyPlanner = 'contingency-planner';
    case Dispatcher = 'dispatcher';
    case Medic = 'medic';
    case OperationsExpert = 'operations-expert';
    case QuarantineSpecialist = 'quarantine-specialist';
    case Researcher = 'researcher';
    case Scientist = 'scientist';
}
