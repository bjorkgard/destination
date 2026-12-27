<?php

namespace App\Games\FourFevers;

/**
 * The fixed values of the rules in docs/rules.md.
 */
final class Rules
{
    public const int MIN_SEATS = 2;

    public const int MAX_SEATS = 4;

    public const int ACTIONS = 4;

    public const int PIECES_PER_FEVER = 24;

    public const int STATIONS = 6;

    public const string START_CITY = 'goteborg';

    /** Cards dealt to each seat, by number of seats. */
    public const array STARTING_CARDS = [2 => 4, 3 => 3, 4 => 2];

    /** Pieces in each city that is infected at the start, in the order the cards are turned. */
    public const array STARTING_PIECES = [3, 3, 3, 2, 2, 2, 1, 1, 1];

    /** The Epidemic card in a deck. All of them are alike. */
    public const string EPIDEMIC_CARD = 'epidemic';
}
