# Four Fevers: simulated matches

Task T52, run again in T54 and T58. Easy and normal bots played 3,000 whole matches each, 1,000 at each difficulty, and every position was checked against the rules. No match failed: no card was lost or doubled, the pieces stayed within their limits, and the infection deck never ran out.

```
php artisan four-fevers:simulate --matches=1000 --seed=1 --level=easy
php artisan four-fevers:simulate --matches=1000 --seed=1 --level=normal
```

Run on 2026-12-31 for version 1.16.0, on the branch `feat/four-fevers-normal-bot` on top of commit `1151cb1`. The same seed plays the same matches, as long as the bot, the engine and the map are the same. Both levels get the same shuffles and roles.

## Normal bots

| Measure                             | 4 Epidemic cards | 5 Epidemic cards | 6 Epidemic cards |
| ----------------------------------- | ---------------- | ---------------- | ---------------- |
| Win rate                            | 28.3% of 1000    | 16.1% of 1000    | 8.5% of 1000     |
| Win rate, 2 seats                   | 42.2% of 334     | 28.1% of 334     | 16.5% of 334     |
| Win rate, 3 seats                   | 29.7% of 333     | 13.8% of 333     | 7.8% of 333      |
| Win rate, 4 seats                   | 12.9% of 333     | 6.3% of 333      | 1.2% of 333      |
| Lost to outbreaks                   | 13.3% of 1000    | 38.9% of 1000    | 62.3% of 1000    |
| Lost to missing pieces              | 8.0% of 1000     | 13.5% of 1000    | 16.1% of 1000    |
| Lost to too few player cards        | 50.4% of 1000    | 31.5% of 1000    | 13.1% of 1000    |
| Turns per match                     | 22.3             | 20.6             | 18.3             |
| Cures per match                     | 2.79             | 2.30             | 1.79             |
| Win rate with Contingency Planner   | 19.3% of 419     | 9.3% of 419      | 3.8% of 419      |
| Win rate with Dispatcher            | 24.8% of 416     | 11.3% of 416     | 5.3% of 416      |
| Win rate with Medic                 | 23.3% of 430     | 13.5% of 430     | 8.1% of 430      |
| Win rate with Operations Expert     | 23.5% of 455     | 14.1% of 455     | 6.6% of 455      |
| Win rate with Quarantine Specialist | 19.4% of 444     | 13.7% of 444     | 7.2% of 444      |
| Win rate with Researcher            | 31.8% of 415     | 14.7% of 415     | 7.0% of 415      |
| Win rate with Scientist             | 33.8% of 420     | 19.0% of 420     | 9.5% of 420      |

## Easy bots

The same numbers as with version 1.7.0.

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

## Normal against easy

- **A normal team wins clearly more often:** 283, 161 and 85 of 1,000 matches, against 53, 24 and 7. By chance alone each of these can be off by at most about 3 percentage points, and the gaps are 23, 14 and 8.
- **It wins more with every number of seats, and with every role.**
- **It finds about twice as many cures** at 4 Epidemic cards, and more than that at 5 and 6.
- **A turn takes under a second.** The longest of the 61,272 turns of the normal bots took 0.73 s of processor time, on a Mac with ten cores. The command prints time by the clock, which also counts waiting when the computer is busy: it said 17.52 s in this run, with many other programs at work, and 0.55 s and 0.48 s in two short runs with less at work. A slower server has not been measured.

## How to read them

- **"28.3% of 1000" is a share of 1,000 finished matches.** A team has two to four roles, so one match counts for each role in it.
- **More seats are harder for both bots.** A normal team won 42% of its matches with two seats and 13% with four, at 4 Epidemic cards. A guess at the reason, which nothing has tested: each player gets fewer cards before time runs out, and a bot looks only one action ahead, so it seldom plans a meeting to share a card.
- **Compare a role with the other roles, not with the win rate at the top.** A match with four seats counts for four roles, and one with two seats for only two.
- **The win rate of a role shows how this bot plays it, not how good the role is.** For normal bots a rate of 25% of 430 matches can be off by about 4 percentage points, so most gaps between two roles mean little. With normal bots the Scientist is highest and the Contingency Planner lowest at every difficulty.
- **Bots always say yes to each other.** A person can say no, and the numbers say nothing about that.

## What they say about the map

- **At 4 Epidemic cards the normal bot mostly loses to time:** half of the matches end because the player cards run out, and 13% with outbreaks. The fevers can be held, but the cures come too late.
- **At 6 Epidemic cards it mostly loses to outbreaks,** 62% of the matches.
- **Nothing here says that a link on the map must change.** The three difficulties come in the right order, and each can be won. The runs do not count outbreaks for each city, so they cannot point out a single city or link.
