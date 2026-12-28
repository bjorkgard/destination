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

    public const int CARDS_PER_DRAW = 2;

    public const int HAND_LIMIT = 7;

    public const int PIECES_PER_FEVER = 24;

    /** The most pieces of one fever in a city. */
    public const int PIECES_PER_CITY = 3;

    /** The number on the outbreak track that loses the match. */
    public const int OUTBREAKS_THAT_LOSE = 8;

    public const int STATIONS = 6;

    /** City cards of one colour that pay for a cure. */
    public const int CARDS_FOR_CURE = 5;

    /** Infection cards from the top of the deck that a Forecast shows. */
    public const int CARDS_IN_FORECAST = 6;

    public const string START_CITY = 'goteborg';

    /** Cards dealt to each seat, by number of seats. */
    public const array STARTING_CARDS = [2 => 4, 3 => 3, 4 => 2];

    /** Pieces in each city that is infected at the start, in the order the cards are turned. */
    public const array STARTING_PIECES = [3, 3, 3, 2, 2, 2, 1, 1, 1];

    /** Infection cards turned in a turn, by step on the track. */
    public const array INFECTION_RATES = [1 => 2, 2 => 2, 3 => 2, 4 => 3, 5 => 3, 6 => 4, 7 => 4];

    /** The Epidemic card in a deck. All of them are alike. */
    public const string EPIDEMIC_CARD = 'epidemic';
}
