<?php

namespace App\Games\FourFevers\State;

use App\Games\FourFevers\Difficulty;
use App\Games\FourFevers\Fever;
use App\Games\FourFevers\Loss;
use App\Games\FourFevers\Phase;
use App\Games\FourFevers\Rules;

/**
 * Everything about one match, with the seed and the order of the decks, which no player may see.
 *
 * A card is a city ID, an event value or the Epidemic card.
 */
final readonly class GameState
{
    /**
     * @param  int  $shuffleCount  How many shuffles the seed has been used for.
     * @param  array<string, Fever>  $fevers  By region.
     * @param  list<SeatState>  $seats
     * @param  list<string>  $playerDeck  The next card is first.
     * @param  list<string>  $playerDiscard  The newest card is last.
     * @param  list<string>  $infectionDeck  The next card is first.
     * @param  list<string>  $infectionDiscard  The newest card is last.
     * @param  array<string, array<string, int>>  $pieces  By city and fever, without those that have none.
     * @param  list<string>  $stations  IDs of the cities with a research station.
     * @param  int  $infectionStep  Step on the track of the infection rate. The first is 1.
     * @param  Phase  $phase  What happens next in the turn. A lost match stays in the phase where it was lost.
     * @param  int  $epidemicsLeft  Epidemic cards of this draw that still wait to be carried out.
     * @param  int  $infectionCardsLeft  Infection cards still to turn in this turn.
     * @param  Loss|null  $loss  Null while the match goes on.
     */
    public function __construct(
        public string $seed,
        public int $shuffleCount,
        public Difficulty $difficulty,
        public array $fevers,
        public array $seats,
        public int $activeSeat,
        public array $playerDeck,
        public array $infectionDeck,
        public array $infectionDiscard,
        public array $pieces,
        public array $stations,
        public array $playerDiscard = [],
        public int $actionsLeft = Rules::ACTIONS,
        public int $outbreaks = 0,
        public int $infectionStep = 1,
        public Phase $phase = Phase::Actions,
        public int $epidemicsLeft = 0,
        public int $infectionCardsLeft = 0,
        public ?Loss $loss = null,
    ) {}

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    public function withSeat(int $seat, mixed ...$changes): self
    {
        return $this->with(seats: array_replace($this->seats, [$seat => $this->seats[$seat]->with(...$changes)]));
    }

    public function withPieces(string $cityId, Fever $fever, int $added): self
    {
        if ($added === 0) {
            return $this;
        }

        $pieces = $this->pieces;
        $pieces[$cityId][$fever->value] = ($pieces[$cityId][$fever->value] ?? 0) + $added;

        return $this->with(pieces: $pieces);
    }

    public function infectionRate(): int
    {
        return Rules::INFECTION_RATES[$this->infectionStep];
    }

    /**
     * Get the seat that must discard before the match goes on. Epidemics are carried out first (R6.2).
     */
    public function seatOverHandLimit(): ?int
    {
        if ($this->phase === Phase::Intensify || $this->phase === Phase::SecondEpidemic) {
            return null;
        }

        return array_find_key($this->seats, fn (SeatState $seat) => count($seat->cards) > Rules::HAND_LIMIT);
    }

    public function piecesLeft(Fever $fever): int
    {
        return Rules::PIECES_PER_FEVER - array_sum(array_column($this->pieces, $fever->value));
    }

    public function stationsLeft(): int
    {
        return Rules::STATIONS - count($this->stations);
    }
}
