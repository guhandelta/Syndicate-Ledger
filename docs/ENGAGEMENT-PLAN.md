# Engagement plan (reusable core for every case)

Approved by Guha 2026-12-04. The fuller reviewed version is the shared doc "Syndicate Ledger: Engagement Core Plan". The rules E1 to E8 live in docs/RULEBOOK.md section 1b.

## Why

The town was only a walk between doors and people, props could not be touched, there was no sound, and a solved puzzle ended in a text card. The puzzles are hard on purpose, so the game needs reward and relief around them.

## The loop

Find, Handle, Crack, Land, Breathe (see RULEBOOK 1b). A case supplies a **case kit**: objects, sound palette, payoffs and breathers, all as data.

## Town objects

| Kind | Verb | Gives |
| --- | --- | --- |
| Clue object | Pick up into a close-up view (turn, zoom, lamp, piece together) | The inputs a puzzle quotes |
| Rumor spot | Overhear | A rumor of a clock event ahead |
| Toy | Ring, pour, crank, toss | Sound and motion only (pays nothing) |
| Keepsake | Pocket into the Notebook satchel | Quiet rewards, never needed for proof |
| Payoff change | See it after a solve | The world noticed |

Found by rank: Junior glints, Detective outline within 3 m, Inspector 1.5 m plus one decoy per lead, Chief no outline plus two decoys (decoy count still open for Guha). The close-up may use flat drawings (ledger, magnifier lamp, model ship case, bollard) until 3D objects exist.

## Puzzle feel

Place: pencil tick. Undo: eraser. Row, column or zone complete: rising chime (only when complete, never "correct"). Mark a statement: paper flip. Wrong check: low thud, never a buzzer. Chain step: page turn. Lead closed: stamp, red string, town change (2 to 4 s, skippable). Rank busted: full cue. Feedback stays under 400 ms and never blocks input. Reduced motion swaps motion for fades. Junior is bouncier, Chief drier.

## Music and licences (checked 2026-12-03)

Moods: harbor day, harbor night, desk, pressure (ticking layer from 8 story hours before sailing, never at Junior), reveal, bust, Junior. The repo is public, so audio is redistributed.

| Source | Licence | Use |
| --- | --- | --- |
| NCS | Own terms, games need a paid licence | Not allowed |
| Kenney Interface Sounds, UI Audio | CC0 | Safe |
| FreePD | CC0 | Safe |
| incompetech (Kevin MacLeod) | CC BY 4.0 | Safe with a credits screen |
| Pixabay, OpenGameArt, Freesound | Per file / unverified | CC0 or CC BY files only, after reading each page |

Never NC, ND or SA. Every file is listed in `assets/audio/CREDITS.md` (title, author, source, licence, date checked). Ogg/Opus, under 6 MB in total, loaded after the first click, and the game works with audio off. A Tamil-flavoured theme comes later (CC BY track, commission or Guha's recording).

## Build order (one PR at a time)

0. This plan and rules E1 to E8 (docs).
1. Sound core and puzzle sounds (buses, volume, mute, cues, credits list, validator check).
2. Land beat: stamp, red string, caught-lying swap, sting, page turn.
3. Music and ambience by state and game clock.
4. Objects core: `objects` in town.json, close-up view, three Detective clue objects.
5. Toys and rumor spots.
6. Payoff changes per solved lead.
7. Objects for every lead and step, decoys, validator rules E1 to E3.
8. Piece-together tool and keepsakes satchel.
9. Case kit template for Case 2.

PRs 1 to 3 also apply to the plain board game. Objects stay a town feature.

## Ideas parked for later

Showing evidence to a liar in a talk, a town that remembers the player, tailing a person on their schedule, a payphone, a camera, window stakeout, hands-on locks, a harbor dog, and a player-built string board.
