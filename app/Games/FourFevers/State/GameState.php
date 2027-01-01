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
     * @param  Loss|null  $loss  Null unless the match is lost.
     * @param  list<Fever>  $cured  In the order they were cured.
     * @param  Question|null  $question  Waits for an answer.
     * @param  int|null  $forecastSeat  The seat that is putting the top infection cards in order.
     * @param  int  $quietNights  How many infection steps will be skipped (R12.6).
     * @param  bool  $isStationFlightUsed  Whether the station flight has been used this turn (R11.10).
     * @param  list<int>  $knownLayers  How many cards lie in each layer that an epidemic or a Forecast has put on top of the infection deck. The top one is first.
     *                                  Everyone knows which cards a layer has, but not their order. A match that was saved before 1.17.0 has none.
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
        public array $cured = [],
        public ?Question $question = null,
        public ?int $forecastSeat = null,
        public int $quietNights = 0,
        public bool $isStationFlightUsed = false,
        public array $knownLayers = [],
    ) {}

    public function with(mixed ...$changes): self
    {
        return new self(...[...get_object_vars($this), ...$changes]);
    }

    public function withSeat(int $seat, mixed ...$changes): self
    {
        return $this->with(seats: array_replace($this->seats, [$seat => $this->seats[$seat]->with(...$changes)]));
    }

    /**
     * @param  int  $change  Pieces to place, or to take away when it is negative.
     */
    public function withPieces(string $cityId, Fever $fever, int $change): self
    {
        $pieces = $this->pieces;
        $pieces[$cityId][$fever->value] = ($pieces[$cityId][$fever->value] ?? 0) + $change;
        $pieces[$cityId] = array_filter($pieces[$cityId]);

        return $this->with(pieces: array_filter($pieces));
    }

    /**
     * @param  list<string>  $cards
     */
    public function withDiscarded(int $seat, array $cards): self
    {
        return $this->with(playerDiscard: [...$this->playerDiscard, ...$cards])
            ->withSeat($seat, cards: array_values(array_diff($this->seats[$seat]->cards, $cards)));
    }

    /**
     * @param  string|null  $movedFrom  The city that gives up its station.
     */
    public function withStation(string $cityId, ?string $movedFrom): self
    {
        return $this->with(stations: [...array_diff($this->stations, [$movedFrom]), $cityId]);
    }

    /**
     * Use one action. After the last one it is time to draw (R4.1).
     */
    public function spendAction(): self
    {
        return $this->with(actionsLeft: $this->actionsLeft - 1, phase: $this->actionsLeft === 1 ? Phase::Draw : Phase::Actions);
    }

    public function infectionRate(): int
    {
        return Rules::INFECTION_RATES[$this->infectionStep];
    }

    /**
     * Get the seat that must discard or play an event before the match goes on. Epidemics are carried out first (R6.2).
     */
    public function seatOverHandLimit(): ?int
    {
        if ($this->phase === Phase::Intensify || $this->phase === Phase::SecondEpidemic) {
            return null;
        }

        return array_find_key($this->seats, fn (SeatState $seat) => count($seat->cards) > Rules::HAND_LIMIT);
    }

    /**
     * Get the seat that the match waits for, in the order that Engine::legalActions() uses.
     */
    public function seatToAct(): int
    {
        return $this->question->askedSeat ?? $this->forecastSeat ?? $this->seatOverHandLimit() ?? $this->activeSeat;
    }

    /**
     * Get the known layers that are left when so many cards are taken off the top of the infection deck.
     *
     * @return list<int>
     */
    public function layersBelow(int $cards): array
    {
        $layers = [];

        foreach ($this->knownLayers as $layer) {
            $taken = min($cards, $layer);
            $cards -= $taken;
            $layers[] = $layer - $taken;
        }

        return array_values(array_filter($layers));
    }

    /**
     * Get the position as every player sees it. Hands are open (R4.3), and so is what is left in a deck, but not its order.
     * Of the infection deck they also know the layers on top.
     */
    public function withoutSecrets(): self
    {
        // Everyone sees the cards of a Forecast that waits for its order (R12.5).
        $infectionDeck = $this->forecastSeat === null ? [] : array_slice($this->infectionDeck, 0, Rules::CARDS_IN_FORECAST);
        $hidden = array_slice($this->infectionDeck, count($infectionDeck));
        $playerDeck = $this->playerDeck;
        sort($playerDeck);

        // The cards below the known layers are one group.
        foreach ([...$this->layersBelow(count($infectionDeck)), count($hidden)] as $layer) {
            $cards = array_splice($hidden, 0, $layer);
            sort($cards);
            array_push($infectionDeck, ...$cards);
        }

        return $this->with(seed: '', playerDeck: $playerDeck, infectionDeck: $infectionDeck);
    }

    public function isCured(Fever $fever): bool
    {
        return in_array($fever, $this->cured, true);
    }

    /**
     * No piece of an eradicated fever is placed again (R5.10), so this stays true.
     */
    public function isEradicated(Fever $fever): bool
    {
        return $this->isCured($fever) && $this->piecesLeft($fever) === Rules::PIECES_PER_FEVER;
    }

    public function isWon(): bool
    {
        return count($this->cured) === count(Fever::cases());
    }

    public function isOver(): bool
    {
        return $this->loss !== null || $this->isWon();
    }

    public function piecesLeft(Fever $fever): int
    {
        return Rules::PIECES_PER_FEVER - array_sum(array_column($this->pieces, $fever->value));
    }

    public function stationsLeft(): int
    {
        return Rules::STATIONS - count($this->stations);
    }

    /**
     * Get the cities that can give up their station for a new one. Only null while one is left to place (R5.5).
     *
     * @return list<string|null>
     */
    public function stationsToMove(): array
    {
        return $this->stationsLeft() > 0 ? [null] : $this->stations;
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            ...get_object_vars($this),
            'difficulty' => $this->difficulty->value,
            'fevers' => array_map(fn (Fever $fever) => $fever->value, $this->fevers),
            'seats' => array_map(fn (SeatState $seat) => $seat->toArray(), $this->seats),
            'phase' => $this->phase->value,
            'loss' => $this->loss?->value,
            'cured' => array_column($this->cured, 'value'),
            'question' => $this->question?->toArray(),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        return new self(...[
            ...$data,
            'difficulty' => Difficulty::from($data['difficulty']),
            'fevers' => array_map(Fever::from(...), $data['fevers']),
            'seats' => array_map(SeatState::fromArray(...), $data['seats']),
            'phase' => Phase::from($data['phase']),
            'loss' => $data['loss'] === null ? null : Loss::from($data['loss']),
            'cured' => array_map(Fever::from(...), $data['cured']),
            'question' => $data['question'] === null ? null : Question::fromArray($data['question']),
        ]);
    }
}
