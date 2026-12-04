# Case kit: what a new case supplies

Every case runs the same loop: **Find** (notice something in the town), **Handle** (work it with your hands to read its inputs), **Crack** (the puzzle), **Land** (the world changes) and **Breathe** (a small optional toy). The loop and its rules E1 to E8 are fixed (RULEBOOK section 1b). A case only fills them in. Everything below is data in the case's files; no game code changes.

Check your progress at any time:

```
npm run kit -- cases/case-02-your-case.json     # per-rank counts and what is still missing
npm run validate -- cases/case-02-your-case.json # the full rule book, including the kit gaps
```

Case 1 (`cases/case-01-harbor-ledger/town.json`) is the worked example. Copy a block from it and change the words.

## 1. The checklist

A case is finished when `npm run kit` says "The kit is complete." That means, for every rank and every lead that has a door in the town:

| Needed | Rule | Where it lives |
| --- | --- | --- |
| A **home** for every puzzle: a clue object, a door or a building | E1 | `home` on each lead in the case file (a chain step takes its lead's home) |
| A **home object** (a clue object that is not a decoy) for every lead with a door | E1, E2 | `objects` in `town.json`, `lead` set, `ranks` set |
| A **payoff mark** for every lead with a door | E4 | `payoffs` in `town.json`, with a caption in both voices |

Everything else is colour, and each rank gets as much as the case wants:

| Optional | What it is | Where it lives |
| --- | --- | --- |
| Decoys | A look-alike clue object (`decoy: true`) that belongs to no puzzle. Case 1: none at Junior and Detective, one a lead at Inspector, two at Chief | `objects` |
| Toys | Ring, crank or pour: a sound and a motion, pays nothing (`kind: toy`) | `objects` |
| Rumor spots | Overhear the rumor of one timed event, exactly as the board says it (`kind: rumor`, `event`, `eventFor` per rank) | `objects` |
| Keepsakes | A small thing to pocket into the satchel (`kind: keepsake`) | `objects` |
| Torn pieces | `pieces` (2 to 4) and `joined` on a clue object, swapped into order in the close-up | `objects` |

## 2. How to write an object

A clue object is written as what is **seen**, never what it means (E2). It gives the inputs a puzzle quotes (a serial number, a smudged hour, a crossed-out PIN) and never the answer, a liar or the proof. Nothing may wait on it (E3): the puzzle page shows the same inputs and says "Comes from: ..." whether or not the object was found.

```json
{
  "id": "cash-box", "name": "Meena's cash box", "look": "cashbox", "at": [6.8, -1.6], "lead": "L1", "ranks": ["detective"],
  "front": "What you see first.",
  "back": "What you see when you turn it over.",
  "lamp": "Faint writing that only shows under the lamp (optional).",
  "note": "The line that goes into the Notebook: what was seen, not what it means."
}
```

- `look` is one of `cashbox`, `tag`, `ledger` (clue), `bell`, `winch`, `jar` (toy), `feather`, `button`, `whistle`, `postcard` (keepsake). New looks are a small change in `TownScene.addObject` and `ObjectCloseup`.
- `at` is a spot on free ground, at least a step from every other object and from the people who stand there. The validator and `tests/town.test.ts` check the ground, and the tests check the spacing.
- A payoff is `{ "id", "door", "look": "seal" | "lantern" | "tape", "offset", "caption": { "crime", "friendly" } }`, beside the door whose lead it marks.
- Junior reads the `friendly` voice, so give every caption and every Junior object a kid-safe line.

## 3. Order of work for Case 2

1. Write the rank stories and leads (RULEBOOK sections 1 to 5). Give each lead a `home`.
2. Lay out the town: buildings, doors (`leadFor` per rank), people, the clock.
3. Run `npm run kit`: it lists, per rank, every lead still missing a home object or a payoff.
4. Add the home objects and payoffs, then decoys at the ranks that need to look harder.
5. Add toys, rumor spots, keepsakes and torn objects until the town feels lived in.
6. Run `npm run validate`, `npm run check`, `npm test` and the e2e suite.

## 4. What a kit does not do

It does not change a puzzle, the clock, a proof or an ending. Sound, music and the end-of-lead beats come from the game (RULEBOOK 1b); a case only chooses where they happen. Case 1's report, for comparison:

```
rank       leads  homes  decoys  payoffs  toys  rumors  keepsakes  torn
junior     6      6      0       6        3     0       4          1
detective  4      4      0       4        3     4       4          1
inspector  4      4      4       4        3     3       4          0
chief      4      4      8       4        3     3       4          1
```
