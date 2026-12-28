# Four Fevers: simulated matches

Task T52, run again in T54. The easy bot played 3,000 whole matches, 1,000 at each difficulty, and every position was checked against the rules. No match failed: no card was lost or doubled, the pieces stayed within their limits, and the infection deck never ran out.

```
php artisan four-fevers:simulate --matches=1000 --seed=1
```

Run on 2026-12-28 with version 1.7.0, on the branch `feat/four-fevers-solo-match` on top of commit `bb4c0a9`. The same seed plays the same matches, as long as the bot, the engine and the map are the same.

## Results

| Measure                             | 4 Epidemic cards | 5 Epidemic cards | 6 Epidemic cards |
| ----------------------------------- | ---------------- | ---------------- | ---------------- |
| Win rate                            | 5.3% of 1000     | 2.4% of 1000     | 0.7% of 1000     |
| Win rate, 2 seats                   | 12.6% of 334     | 5.7% of 334      | 1.8% of 334      |
| Win rate, 3 seats                   | 3.3% of 333      | 1.5% of 333      | 0.3% of 333      |
| Win rate, 4 seats                   | 0.0% of 333      | 0.0% of 333      | 0.0% of 333      |
| Lost to outbreaks                   | 49.7% of 1000    | 69.9% of 1000    | 74.9% of 1000    |
| Lost to missing pieces              | 19.3% of 1000    | 22.4% of 1000    | 23.7% of 1000    |
| Lost to too few player cards        | 25.7% of 1000    | 5.3% of 1000     | 0.7% of 1000     |
| Turns per match                     | 18.4             | 14.7             | 12.8             |
| Cures per match                     | 1.43             | 0.92             | 0.63             |
| Win rate with Contingency Planner   | 1.7% of 419      | 0.7% of 419      | 0.2% of 419      |
| Win rate with Dispatcher            | 2.6% of 416      | 0.7% of 416      | 0.0% of 416      |
| Win rate with Medic                 | 3.7% of 430      | 3.0% of 430      | 0.5% of 430      |
| Win rate with Operations Expert     | 3.7% of 455      | 2.0% of 455      | 1.1% of 455      |
| Win rate with Quarantine Specialist | 4.5% of 444      | 2.0% of 444      | 0.5% of 444      |
| Win rate with Researcher            | 4.1% of 415      | 1.0% of 415      | 0.2% of 415      |
| Win rate with Scientist             | 6.9% of 420      | 2.9% of 420      | 1.0% of 420      |

"5.3% of 1000" is a share of 1,000 finished matches. A team has two to four roles, so one match counts for each role in it.

## How to read them

- **They measure an easy bot, not the map.** It treats what is near and does not plan with its team, so it loses nearly always. Wait for the normal bot (T58) before a link on the map is changed.
- **Few wins make the win rates uncertain.** The team won 53, 24 and 7 of the 1,000 matches. By chance alone, a rate of 5% of 1,000 matches can be off by about 1.4 percentage points, and one of 4% of 430 matches by about 2. Small gaps between two roles mean nothing.
- **Cures per match tell the difficulties apart better**, since every match counts there and not only the few that are won.
- **More seats are harder for this bot.** It won none of the 999 matches with four seats. A guess at the reason, which nothing has tested: each player gets fewer cards before time runs out, and this bot does not go to meet another player to share them.
- **Compare a role with the other roles, not with the win rate at the top.** A match with four seats, which this bot never won, counts for four roles, and one with two seats for only two.
- **The win rate of a role shows how this bot plays it, not how good the role is.** The bot never takes a flight that costs a card, never moves another player's pawn, and never uses the Operations Expert's flight or the Contingency Planner's role card. Those roles may look weaker than they are.
