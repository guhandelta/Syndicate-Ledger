# நிழல் கணக்கு (Nizhal Kanakku): Rule Book and Case 1 Brief

This is the rule book for நிழல் கணக்கு (Nizhal Kanakku, "the shadow ledger", formerly Syndicate Ledger) and the brief for its first case, "The Harbor Ledger". Every new case, puzzle, feature or code change gets checked against it before it ships. The living version is a shared doc. This file is the copy that travels with the code, so update both together.

- **Sections 1 to 5 are the standard.** They define what the game is and the rules every case must follow. Change them only on purpose, and record the change in the change log in section 10.
- **Section 6 is Case 1.** It is the first case built to the standard and serves as the reference example.
- **Sections 7 to 9 are the build spec.** They cover the case file format, the quality checklist and the code standards.

Words in **MUST** are hard rules. Words in **SHOULD** are strong defaults that can be broken with a written reason.

## 1. Design pillars

Six pillars decide every design argument. If a feature doesn't serve at least one of them, it gets cut.

1. **The math is the evidence.** Every story fact the player learns MUST come from solving a puzzle or from checking a statement against a grid. Nothing is revealed just by reading.
2. **Trust is earned and tested.** People lie for reasons. A lie MUST always be catchable through logic, never through guessing or trial and error.
3. **Every puzzle is fair.** Every puzzle MUST have exactly one solution that can be reached by deduction alone.
4. **Time is a choice, not a stopwatch.** Pressure comes from the in-game clock and the actions you spend. Real-time timers are optional extras only.
5. **One story, every age.** A case is written once and played at any difficulty. Difficulty changes the puzzles, never the plot.
6. **Built to be authored.** Cases are data, not code. A new case MUST be writable without touching game logic.

### 1b. Engagement rules

Every lead in every case runs through five beats: **Find** (notice something in the town), **Handle** (work it with your hands to read its inputs), **Crack** (the puzzle, with sound and feel), **Land** (the case file is stamped and the world changes) and **Breathe** (a short optional toy after a hard puzzle). The beats are fixed; each case only fills them with its own objects, sounds and music (the case kit). The full plan is docs/ENGAGEMENT-PLAN.md.

- **E1. Every puzzle has a home.** Each puzzle (chain step, side lead, main lead) MUST name the object or place it comes from.
- **E2. Objects carry inputs, never answers.** Handling an object may reveal fixed story facts or carried numbers. It MUST NOT reveal a solved answer, a liar or a proof.
- **E3. Nothing is lost by not looking.** A puzzle opened without handling its object shows the same inputs and says where the object is. Curiosity earns flavour, small favors or quiet marks, never fairness.
- **E4. Every solve changes the world.** A solved lead MUST have a visible and audible result on the board, in the town or in a person.
- **E5. Hard is followed by easy.** After a hard puzzle or a chain's last step a breather is within reach. It is never forced and can be skipped.
- **E6. Feel never costs time or truth.** Sound, animation, objects and breathers MUST NOT move the clock, change an answer, or block input for more than half a second.
- **E7. Sound follows the case.** Music changes with the loop and the clock, every sound has an off switch, and every sound that carries meaning also has a visual.
- **E8. Data, not code.** Objects, breathers, payoffs, cues and moods live in `town.json` and the case file.

## 2. Core puzzle rules

Every puzzle is an N×N grid filled with 1 to N, with no repeats in any row or column, plus zones and statements that pin down one solution.

**The grid**

- Rows are time slots and columns are people.
- Sizes are 4×4, 5×5, 6×6 or 7×7. A zone MUST be 1 to 5 cells, joined edge to edge, with its total shown in its top-left cell.

**Two kinds of grid**

- **Ledger grids** (cash): a cell is the $k a person moved that hour. Clues are sum zones. The story explains the no-repeats rule: the syndicate never sends two couriers with the same amount in one hour, and never sends a courier with the same amount twice.
- **Surveillance grids** (rooms): a cell is the room a person was in that hour, numbered 1 to N along the pier. One person per room each hour, and nobody visits the same room twice. Clues are camera sightings (a few cells given) and position statements such as "Vex and Kane were in rooms right next to each other at 10pm". No sum zones.

**Statements**

- A statement is something a character says that can be checked against the grid, such as "At 10pm, Vex moved more than Kane" or "Meena's 9pm and 10pm runs add up to $7k".
- Each statement belongs to a speaker, and the speaker's reliability decides whether it is true (section 4).
- Every statement MUST be a rule the code can check. Opinions and vague hints are flavor text only.

**The liar rule**

- The player is told how many statements in a puzzle are false, for example "exactly one of these statements is a lie". At the Chief preset the player gets a range instead (for example "1 or 2"), and the solution is still unique.
- The zones or sightings alone MUST allow at least 2 valid grids. That makes the statements necessary.
- Those clues plus statements, with an allowed number of lies, MUST allow exactly one grid and exactly one set of liars.
- A puzzle is solved when the grid is complete **and** the player has marked every statement as True or Lie. Accusing a liar is part of the solve, not a bonus.

**Other kinds of lead (timeline)**

A lead is not always a grid. A **timeline** lead gives N moments of the night and N times, and the player puts each moment at its own time (4, 5, 6 or 7 moments by rank, as the grid sizes).

- Witnesses say when moments happened: at a time, not at a time, before another moment, right before it, or a stated number of steps apart. Some statements are lies, exactly as in the grids, and the player is told how many.
- The same fairness rule applies: the statements with an allowed number of lies MUST leave exactly one order, `npm run validate` proves it, and the player marks every statement True or Lie before the lead closes.
- No easy path: every timeline needs at least "before" statements (Junior), and Inspector and Chief timelines need "right before" or "steps apart". The Chief timeline starts with one moment fixed in place.
- Allies work here too: forensics fixes a picked moment, the partner points at a wrong moment or the next one to think about, the informant sells one extra true statement, and a witness who leaves is covered by showing the moments that keep one answer.
- **Cipher** (crack a code, engine only so far): a safe or lockbox code of 4, 5, 6 or 7 different digits (by rank), taken from 1 to one more than the size. Witnesses say what a digit is, is not, whether it is even or odd (reading one digit), that one digit is bigger than another (comparing), or that two digits add up to something or are some number apart (arithmetic). Some witnesses lie and the player is told how many. Same one-answer and no-easy-path rules: Junior needs at least one comparison, higher ranks at least one sum or gap. A lead is a cipher by `"type": "cipher"` (no `columns` or `rows`). The player picks a place of the code and enters a digit, or uses the picker beside it; digits already used twice are marked. Partner and forensics help, informant tips and a witness leaving work as on the other puzzle types. Difficulty by rank is `CIPHER_RULES`.
- **Stakeout** (place a watcher in every district): the lead is a map of N x N squares cut into N coloured districts (a patrol, a camera or a stakeout team stood in each). The player puts exactly one watcher in every district, never two in the same row or column and never on touching squares (corners count). Because few layouts obey those rules, the map itself is what scales by rank: Junior 5x5, Detective 6x6, Inspector 7x7, Chief 8x8 (`STAKEOUT_RULES`). The map alone allows a few layouts (`minBase` to `maxBase`), so witnesses are needed: they say which row or column a district's watcher stood in, whether it stood on a square, that one district's watcher stood further up or further left than another's, or how many rows or columns apart two stood (grades 1, 2 and 3). Some witnesses lie and the player is told how many; there is exactly one layout that fits the allowed number of lies, and at most one witness gives a square away outright. Districts are always one connected piece, each at least two squares, and every one holds its watcher. A lead is a stakeout by `"type": "stakeout"` with `districts` (8 names, most important first; smaller ranks take the first N), an optional `watchers: { one, many }` for what stands in each district ("patrol", "watchman"), and no `columns` or `rows`. The player taps a square to place the watcher of its row (tap again to take it off) or uses the arrow keys; watchers that break a rule against each other are outlined in red. Partner and forensics help (forensics confirms the picked row), informant tips and a witness leaving work as on the other puzzle types. The generator draws the answer, grows the districts out of it, and checks uniqueness over every allowed layout (`verifyStakeout`).
- A lead names its type in the case file (`"type": "timeline"`), lists its `moments` (most important first) and its `rows` as the times, and has no `columns`.
- **Network** (who was in contact with whom): the people of the lead are its `columns` (4, 5, 6 or 7 by rank), and the player decides every pair of people as "in contact" or "never in contact". The player is told how many contacts each person had (a phone bill's count), and the screen counts the contacts found so far. The counts alone always leave several networks, more at higher ranks (`NET_RULES`), so the witnesses are needed. Witnesses say who was or was not in contact, who had a contact in common, or that one person was in contact with exactly one of two others; some lie, and the player is told how many. Hints work like the timeline: the partner points at a wrong pair or an undecided one, forensics settles a picked pair, and a witness who leaves has the pairs shown that keep the lead solvable. A lead is a network by `"type": "network"`; it has no `rows`.
- **Map** (a timeline over a floorplan): the moments are rooms joined by corridors, and the night is a walk through them, one room per time, so rooms at neighbouring times must be joined. More corridors mean more wrong walks to rule out; a map is only built when at least a set number of walks are possible, so it is never trivial. A lead becomes a map by adding `"map": true` to a timeline lead; the corridors are drawn up when the puzzle is generated (more of them at higher ranks, see `MAP_RULES`) and listed on the screen.

**Player tools**

- Pencil marks, undo and redo.
- Mistakes are highlighted only when the difficulty preset allows it (section 5). Repeated numbers in a row or column are always shown.
- Allies give hints (section 4). There is no free "reveal" button.

### 2c. Linked clues

Puzzles within a rank are one investigation, not separate puzzles. A lead may have `links`: statements that quote an earlier lead's answer, so a number or a person in one puzzle must be read off another.

- A link only quotes a lead that opens before it, so the player has already solved it. The clue is worded as a pointer back ("the same as what Vex moved in the hour Kane moved $3k, in the cash book"), and the Evidence button shows every solved answer.
- Wording by rank: Junior names the cell itself. Detective and above describe it through another person's figure in the same hour, so the player looks twice.
- To the solver a link is an ordinary claim with the earlier number filled in, so the one-answer rule, lie counts and technique grades apply unchanged.
- Two checks make each link real: the puzzle is **not** solved without its link clues (needed), and the link clues with the base clues **do not** settle it (not enough alone). A `herring` link is a true clue that is left out of the first check; it costs time, never correctness.
- A cipher lead may have a `message`: a word hidden under the code (capital letters, one per place; a rank whose code has another length plays the plain digit code). Each letter of the scrap is moved on by the digit of its place, so the right code reads it back and a wrong one reads gibberish. The fact must say the word, and `npm run validate` checks it.
- Case file: `links: [{ from, take: "number" | "person", use: "is" | "sum" | "apart" | "linked", ranks?, speaker?, herring?, valueFrom?, story? }]` on a lead. `npm run generate` builds each rank's leads in order and plants the clues; `npm run validate` checks that every link quotes its source exactly and passes both proofs.
- A stakeout takes a link as "is" (a district's watcher stood in the row or column that number names) or "apart" (two districts' watchers stood that many rows or columns apart), and its answer can be quoted by later leads (the row or column a district's watcher stood in). In a link `story`, `{when}` is "row"/"column" ("rows"/"columns" for a gap).
- **Every puzzle after the first in a rank takes 2 or 3 link clues**, at least two of them from the puzzle just before it (a network takes one person link, as the puzzle before it may have no people). A strategic player weighs them: some links are `herring` decoys (Detective L3, Chief L2 and L4) that are true but not needed, some are "add up" clues (`use: "sum"`) that only matter combined with another figure, and a person link may carry `valueFrom`, a two-step clue that needs two earlier answers (find the number in one, then the person who has it in another).
- A link may carry a `story`: the clue worded through the story (a torn slip, a whisper, a margin note) instead of the plain pointer, with `{q}` where the earlier answer is quoted and `{a}`, `{b}`, `{when}` for the people, moments, digits or hour. The story only changes the wording, never what the clue says, so every check above is unchanged.
- **Fresh puzzles each game.** A new case at any rank builds its own puzzles in a background worker (src/game/buildRank.ts), so no two games repeat, and every link, proof and grade rule applies as for the shipped ones. The seed that built them is saved with the game, together with the puzzles themselves, so a reload or an update of the game never changes puzzles the player has notes on. If a worker is missing, errors, or takes more than 45 seconds, the shipped puzzles (seed 0) are used, so starting a case never fails. `?seed=0` in the address plays the shipped puzzles, `?seed=N` replays one build.

### 2d. Decode leads, side leads and case files

- **Decode leads.** A lead with `"type": "decode"` and `decode: { variant }` is a deduction with one typed answer (a code, a time, a name, an amount, a PIN). Every variant recomputes its own unique answer from its data, and a puzzle is kept only when that check gives the answer it drew. Variants: book cipher, phone keypad, shift, date, check digit, safe dial, Bulls and Cows, smudged PIN, balance scale, torn receipt, time zones, cooling cup, tower triangulation, dice, nonogram lock plate, the altered copies (`twin`), the false anchor (`anchor`), the unreliable witness's watch (`offset`), the red herring ledger (`mirror`), the reverse-psychology lock (`opposite`), the lazy PIN (`pin`), the fraud detector (`benford`), the prisoner's dilemma (`dilemma`), the framing-effect headcount (`framing`), and the field-work five: the owner's safe lock (`safe`: a 4 to 6 digit code from the owner's own rules, divisibility from Inspector up), the informants (`informants`: straight ones never lie, crooked ones always do, from Inspector up one is two-faced, and every sorting that fits points at one culprit), the gangway crossing (`crossing`: two at a time, one lantern, the fewest minutes the crew needed, from Inspector up the obvious plan is a trap), the fire fuse (`fuse`: the burnt rig gives the clock time of the fire) and the crate sweep (`sweep`: opened crates' tags count the goods next to them, pure deduction, no guessing). A decode lead names the people its moment is about in `decode.people` (cast ids; the informants and the crew are drawn from them) and dresses the exhibits as the story's own things with `decode.scene` (`titles`, `question`); only the wording changes. The Stroop keypad and subliminal single frames are parked, and Lights Out and pipe routing are left out: they prove nothing about the case.
- **Carried numbers.** A decode lead after the first takes two numbers from the lead before it (or two fixed story facts), shown as a pointer back. A build keeps a puzzle only if misreading either number changes the answer. If a lead's links find no usable number in the answer before it, the rank build rebuilds that earlier decode lead from another seed.
- **Side leads.** A lead with `side: { opensOn, reward }` stays off the board until an offer is accepted, is never part of the proof, the endings or the "leads solved" count, has no door in the town, and pays favors and/or hours when solved, but only if it is the one picked for the game. Each game picks one side lead per rank at random (`sideHelps`, chosen when the game starts); the other pays nothing, and the player is not told which is which. Case 1 has eight (JS1, JS2, LS1, LS2, IS1, IS2, CS1, CS2).
- **Lead chains.** A lead can be worked as a chain of puzzles, three or four for a main lead and two or three for a side lead. The lead's own puzzle is the last one (`stages` lists the ones before it, each with `stageOf`), and the lead closes, and everything that waits on it moves on (the next lead, the proof, the endings, the "leads solved" count), only when that last puzzle is solved. The board shows a chain once, under its `heading`, as "Puzzle 2 of 3"; each puzzle has its own title, intro and finding, which goes into the case notes as soon as it is solved. The first puzzle carries the lead's whole cost in hours (the rest cost nothing), and a clock event that adds cost lands on that first puzzle. Solving a step opens a message with a button on to the next puzzle; a step is never proof on its own. Every puzzle after the first quotes two numbers from the two puzzles before it (the first quotes two fixed story facts from the rank below), so each answer is a key to the next two puzzles; a side chain quotes its own first puzzle and one main lead. A step has a `decode.level`, so the difficulty rises through the rank: Junior plays level 1, Detective runs from level 2 to 3, Inspector from 3 to 4 and Chief stays at 4 (its chains are the longest); no two puzzles of one chain are the same kind. Marks (`flagsOnSolve` with a `mark:` prefix) are set when a lead closes and carry into the next rank as before. A mark with the `mark:carry:` prefix also reaches later cases: once the rank is won it is kept in the case's progress, and every other case starts with it set (`carriedMarks`), so a side task in one case can quietly help in a later one. Case 1 has three: the berth fee stubs (CS1, `mark:carry:ilango-word`, for Case 2), Cole's locker (IS2, `mark:carry:cole-pawn-ticket`, for Case 3) and the trust's audit date (CS2, `mark:carry:early-signature`, for Case 3). Cloud saves keep the marks of both copies. Detective's chains: Meena's cash box (date, receipt, dial), the dock gate (zone, check digit, book), Tip's money (smudged PIN, twin ledgers, lazy PIN) and the harbormaster's ledger (cooling cup, cell towers, berth dial, shift), with side chains for Kane's crate count and Kane's locker. Every rank plays chains. Junior's six main leads are chains of two (a short level-1 decode puzzle, then the lead's own grid; the grid does not quote the step, but the next lead's first puzzle quotes the lead and the step before it) and its two side leads are chains of two. Inspector's four main leads are chains of 3, 3, 4 and 4 puzzles: Crane's alibi dinner (bill, reservation, order book), the ice house office (padlock, stock tags, cup), the copy house (scribe's watch, lazy PIN, scrambled note, towers) and the roster lockbox (register, ink receipt, box padlock, smudged keypad); its side leads are chains of two. Chief's four main leads are chains of 3, 4, 4 and 4 puzzles: Mano's letter, Mano's payment slips, Ilango's berth book and the roster drawer; its side leads are chains of two. A side lead's first puzzle is the old side puzzle (opened by the offer, quoting nothing), and the lead's own puzzle comes after it and quotes it and a main lead the offer comes after. Inspector's mark discounts sit on the first puzzle of each chain, which carries the cost (never below one hour). A save made before a lead became a chain is not continued.
- **Case files.** From Detective up the board has a drawer of the rank below's findings, by lead title. One page costs 1 favor, the whole file 2 favors (offered while two or more are left). Favors are the current rank's own, so they reset each rank. Bought findings join the notes and are saved (`recovered`). Nothing is replayed and results never change. The fixed story facts a rank's clues lean on are listed for free.

## 3. Investigation layer

A case is an evidence board of linked leads, played against an in-game clock. Each solved lead produces facts that open new leads, until the player makes a final accusation.

**The loop**

1. Pick an open lead on the board.
2. Pay its time cost on the clock.
3. Solve its grid and mark which statements are true or false.
4. Collect the facts it produces. New leads open, trust levels change, and scheduled events may fire.
5. Repeat until the player chooses to make the final accusation, or time runs out.

**The clock**

- Each case has a fixed budget of clock steps. Clock time only moves when the player takes an action.
- **Time of day.** A case clock with `start`, `stepHours` and `steps` is a real clock: the case opens at hour `start` of Day 1 and each step the player spends is `stepHours` hours of story time, so the board shows the day, the hour and how long is left ("Day 2 · 10 AM · 32 hours left, until dusk on Day 3"), and every cost is shown in story hours. A clock with only `days` and `hoursPerDay` is the older abstract budget, with no time of day. Case 1 opens at 6 PM on Day 1, one step is 4 hours, and its 12 steps end at dusk on Day 3, when the ship sails. The town's light follows this clock. **Lead windows.** A puzzle (the first of a chain, or a later step that is somewhere else) can carry a `window` with `hours` (ranges of the hour of day), a `why` line and, where the story allows, a `talk` line. It is checked when the puzzle is first opened, never again once it is begun. Outside it the lead card says when it opens ("Opens at 10 PM, in 4 hours", or "Open now") and the player can **Wait** until then (the clock runs on and events fire on the way) or, when there is a `talk` line and a favor, **Talk your way in** for 1 favor. A window that does not open again before the case ends offers no wait. A window marked `hidden` (Chief) is not on the board until the player has found the lead shut once. Windows apply only on a time-of-day clock, so Junior has none. **The clock tower.** A town can set `tower: { on: <building id> }` and add a door with `goto: "clock"`. The tower stands on that building, its hands are the game clock (they ease forward as the town's light does) and a red mark on the face sits at the sailing hour. At its foot the timetable board lists the time and hours to sailing, which shops are open and when they change, who is away, and every lead waiting on a window, hidden ones included (reading the board counts as finding them). It offers **Wait until...** for each hour a shut lead opens. It does nothing where the clock is off. The plan behind it is docs/TIME-OF-DAY-PLAN.md.
- Scheduled events fire at the start or end of a day, or when a condition is met. Events MUST be shown on the board as rumors ahead of time, so missing one is the player's choice and not a surprise. An event that targets a lead does nothing once that lead has been started.
- When the clock runs out, the player MUST make an accusation with whatever evidence they have.

**Action costs**

| Action | Cost | What it gives |
| --- | --- | --- |
| Work a lead | 2 steps (8 hours in Case 1) | The lead's facts |
| Pay the informant | 1 step (4 hours) + 1 favor | One extra true statement for a puzzle |
| Call in an ally | 1 or 2 favors | That ally's ability, once |
| Final accusation | None | Ends the case |

**Favors** are the second resource. Each preset sets the starting number. The player earns one each time they expose a liar.

**Trust**

- Each character has a hidden reliability: Honest, Mistaken, Liar or Double agent.
- The board shows a trust meter for each person: Unknown, Suspicious, Caught lying, Honest mistake or Verified. It updates as the player marks statements and solves leads.
- Once the double agent is caught lying, they stop selling tips.
- Trusting the double agent costs the player something concrete, such as an event that fires or a lead that costs more. It MUST never make the case unwinnable.

**Accusations**

- An accusation needs proof. The player names a person, then ticks the solved leads that prove it. The case file lists, per provable person, the leads they need (`proof`) and which people each lead points to (`pointsTo`). A right name with missing or unrelated evidence is refused.
- Every refusal says only "Not proven", never whether the person is guilty.
- The player has 3 accusation tries for the whole game, shared by everyone they accuse, in every rank. Each rank still lists how many different people may be accused (Junior 4, Detective 3, Inspector 4, Chief 5), but with 3 tries that cap is never reached, so in practice the tries are the limit. When the tries are gone, the case is lost, and the player can restart with their notes kept. The count is per game, not per person, so the same person can be accused again while tries remain, and a wrong accusation of one person does not lock out the others.
- An innocent person who is refused stops cooperating: any lead of theirs not yet started costs +1 hour (only while the clock is on). Their trust meter reads "Won't talk".
- The case is lost when time runs out with no accusation left to make, or when nobody who can be convicted is still open to accusation. The case-lost screen reveals nothing, the save is deleted and all notes are cleared. When the clock ends the player still gets a last chance to accuse.
- A case MUST be winnable: every provable person's `proof.needs` are leads that point to them, and the validator checks this.

## 4. Cast roles

| Role | What they do | Typical reliability |
| --- | --- | --- |
| Suspect | A column in the grids; part of the syndicate or wrongly accused | Liar or Honest |
| Witness | Gives statements about what they saw | Honest or Mistaken |
| Informant | Sells extra statements for time and favors | Double agent |
| Ally | Has one ability the player can call in | Always Honest |
| Boss | The final target; shown to the player as an ordinary suspect | Never speaks directly |

**Reliability rules**

- **Honest:** every statement is true.
- **Liar:** at least one statement in each puzzle they lie in is false, and they lie to protect a named person.
- **Mistaken:** one statement is false through an honest error. It counts toward a puzzle's liar total, but catching it shows as "Honest mistake", not "Caught lying".
- **Double agent:** honest at first so they earn trust, then false at a key moment written in the case file.

**Allies**

| Ally | Ability | Cost |
| --- | --- | --- |
| Forensic analyst | Reveals one cell of your choice | 1 favor |
| Accountant | Lists what a zone can hold, given the grid so far | 1 favor |
| Undercover cop | Confirms whether one statement is true | 2 favors |
| Old partner | Points to the next deduction and explains it, without filling anything in | 1 favor |

**Character rules**

- A character's lies MUST have a motive the player can find by the end.
- Each case SHOULD have 5 to 11 characters. Allies don't count toward this limit.
- A case has exactly one `boss` and may have one `mastermind`: the person above the boss. A mastermind is a suspect like the boss, and like the boss may lie without a `protects` motive.
- In the case file a person can carry `ranks` too: they then appear on the board, the accusation list and the intro only at those ranks. A person marked `unseen` (a voice on the phone, a name on a letter) has no town figure and needs no portrait faces; the board shows initials.
- In the town file a person can carry `ranks`, the ranks whose town they stand in (a person nobody has met yet at lower ranks). Left out, they are there at every rank.
- Each character gets a name, a one-line description, an icon and a color that never matches a zone color.

## 5. Difficulty presets and age scaling

Every case MUST play at all four presets. The plot, cast, leads and endings stay the same.

| Setting | Junior (7+) | Detective (10+) | Inspector (14+) | Chief (adult) |
| --- | --- | --- | --- | --- |
| Grid size | 4×4 | 5×5 | 6×6 | 7×7 |
| Liars told as | Exact count | Exact count | Exact count | A range, such as "1 or 2" |
| Lies flagged "Unverified" | Yes, the liar is marked | Possible liars marked | No | No |
| Clock | Off | On, +2 steps (in Case 1, fog holds the ship to the 2 AM tide) | On | On |
| Scheduled events | Off | Shown as rumors | Shown as rumors | Some hidden |
| Mistake highlighting | Instant | On request | Off | Off |
| Starting favors | 6 | 4 | 3 | 2 |
| Tone | Friendly mystery | Crime | Crime | Crime |

**Tone rules**

- Every player-facing text can have a "friendly" version for Junior and a "crime" version for everything else. Junior swaps cash for coins, and the syndicate becomes a sneaky gang.
- No violence is shown at any preset. Crimes are theft, smuggling and fraud.

**Puzzle difficulty** comes from the solving techniques a grid needs. The generator MUST grade each grid and reject any above the preset's level:

1. Singles: only one number fits a cell, or a number fits only one cell in a row or column
2. Small zones and statements (3 cells or fewer) narrowing their cells
3. Any zone or statement narrowing its cells against what is left in the rows and columns
4. Testing a number and following it to a contradiction

Junior allows up to 2, Detective up to 3, Inspector and Chief up to 4. The first lead of a case (the tutorial) is capped at 3. Finding the liars is on top of the grid techniques.

## 6. Case 1 brief: The Harbor Ledger

Case 1 is a 4-lead, 3-day case in which $90k vanishes from Crane Shipping. The trail leads to the company's own owner, who reported the theft himself. It teaches every core mechanic once: both grid types, a mistaken witness, a liar, a double agent, a scheduled event and a branching ending. Version 1 ships with this one case only.

**Setup**

Port Calder, a rainy harbor town. Silas Crane reports $90k stolen from his shipping company's safe. The player is a newly promoted detective, it is 6 PM on Day 1, and the cargo ship sails at dusk on Day 3 with the money on board.

Junior version: the Gold Coin Festival prize chest is empty, and the Tidewater Gang is hiding the coins before their boat sails.

**Cast**

| Character | Role | Reliability | One line |
| --- | --- | --- | --- |
| Vex Lorne | Suspect | Liar | Courier who moves the cash; lies to protect the boss |
| Kane Hollis | Suspect | Honest | Dock foreman; looks guilty, isn't |
| Meena Selvi | Witness | Mistaken | Fish market owner; sometimes rushed |
| Nevethitha Rajan | Witness | Honest | Night guard; leaves town at the start of Day 2 |
| Capt. Karunakaran Velu | Witness | Honest | Captain of the ship that leaves at dusk on Day 3. The 7th person in every grid, so seen only at Chief (7×7) |
| Capt. Ilango Thangaraj | Witness | Honest | Harbormaster; keeps the berth book. In the case and the town at Chief only |
| Selvi Murugan | Witness | Honest | Dock clerk; keeps her own tally sheet of every crate on the quay. In the case and the town at Inspector and Chief, on the quay between Warehouse 9 and the Fish hall |
| Franklin Mano | Mastermind (unseen) | Liar | Shipping broker and port investor above Crane. Chief only; never in the town, known by his letters, calls and payments. Accused at Chief |
| "Tip" Callahan | Informant | Double agent | Helpful at first, then works for the boss |
| Silas Crane | Boss | Never speaks | Shipping owner who staged the theft |
| Kavya Narayanan | Ally | Honest | Accountant |
| Sgt. Devaraj Kumar | Ally | Honest | Old partner |
| Dr. Lin Abara | Ally | Honest | Forensic analyst |
| Officer Cole | Ally | Honest | Undercover cop |

**Leads**

| # | Lead | Opens when | Grid type | Liars (Inspector) | Fact it gives |
| --- | --- | --- | --- | --- | --- |
| L1 | Fish market cash book | Start (tutorial) | Ledger | 0 | Cash moves through the fish market; Vex carries the biggest bags |
| L2 | Dock camera log | After L1 | Surveillance | 1 (Vex) | Vex was in Warehouse 9 at midnight, not at home |
| L3 | Tip's payment records | After L1 | Ledger | 1 (Tip) | Payments go to an account owned by Crane Shipping |
| L4 | The harbormaster's private ledger | After L2 and L3 | Ledger, hard | 2 (Vex, Meena mistaken) | Crane staged the theft |

**Clock and events**

The clock opens at 6 PM on Day 1 and runs 12 steps of 4 hours, to dusk on Day 3. Working all four leads costs 8 steps, so the player has 4 steps (16 hours) for informants and side choices. At Detective, fog holds the ship 8 hours longer, to the 2 AM tide (Capt. Karunakaran says so).

- **10 AM on Day 2: Nevethitha leaves town.** If L2 hasn't been started by then, Nevethitha's statements are lost unless the player tracks her down (1 step + 1 favor).
- **Tip's trap.** After L1, Tip offers to "look after" Warehouse 9 for 1 favor. If the player accepts, the warehouse burns at 2 AM on Day 3, and if L4 hasn't been started by then it costs 1 extra step (4 hours).
- **Night events (Detective, Inspector, Chief).** Each has a rumor on the board and does nothing once the lead is started or solved. Detective: at 10 PM on Day 2 Tip moves his lockbox to the ship, so L3 costs 1 more step. Inspector: at 6 AM on Day 3 the ice crew washes the office cups (I2 +1 step) and the side witness takes the morning ferry (IS1 +1 step). Chief: at 10 AM on Day 3 Ilango hands the berth book to Mano's courier (C3 +1 step).
- **Dusk on Day 3: the ship sails** (2 AM the night after at Detective). The clock ends and the player must accuse.

**Endings**

| Ending | How you get it |
| --- | --- |
| Full bust | Accuse Crane with L4 solved and Tip exposed |
| The boss walks | Accuse Vex or Tip, or accuse Crane without the full trail |
| Wrong arrest | Accuse Kane, Meena, Nevethitha or Capt. Karunakaran |

The verdict screen MUST explain every lie the player caught or missed, and who each liar was protecting.

## 7. Case file format

Each case is one JSON file in `cases/`, holding the story, cast, leads, events, offers and endings. See `cases/case-01-harbor-ledger.json` for the full reference and `src/game/caseTypes.ts` for the types. Puzzle grids are not written by hand: `npm run generate` builds them from each lead's settings and saves the verified result to `cases/<case-id>/puzzles.json`.

**Format rules**

- Columns and rows are listed most important first. Smaller grids take the first N.
- Every player-facing text field can be a plain string or `{ "crime": "...", "friendly": "..." }`.
- `liars` lists, per preset, which speakers lie in that lead. A speaker listed twice lies twice.
- Event `at` is a step on the clock (0 = when the case opens; on a time-of-day clock step N is `start + N × stepHours` hours, so in Case 1 step 4 is 10 AM on Day 2).
- Generated puzzles are checked in, so every player gets the same case.
- `npm run validate` MUST reject a case that breaks any rule in sections 1 to 5.

**Rank stories**

A case has one main crime, and each rank plays its own story around it (`rankStories`, keyed by rank).

- Each rank story uncovers one part of the crime: a `part` with a title, the question it answers and what the player learns. The case is closed only when every rank's part is uncovered, with any character, in any order. `closing` is the text shown then.
- A rank story may replace the story fields `title`, `setup`, `leads`, `events`, `offers`, `endings`, `proof`, `lost` and `missedClues`. Anything it leaves out comes from the case file, so the cast and the town are shared.
- Ranks are played in order: Junior is always open, and each rank opens once the part below it is uncovered. A solved rank can be played again, for example as another character.
- **Lines.** Any line (greeting, opinion) can carry a `face` (neutral, suspicious, caught-lying, nervous, angry, smug, scared), a `tell` (a short stage direction, a hint and never proof) and a `when` condition (leads solved or not, flags, people accused or caught lying, the character played). `...` is a pause and `*word*` is stressed when the line is spoken.
- **Greetings and opinions.** `greetings` are extra greetings with a `when`; the first that holds wins over `greeting`. `opinions` say what a person thinks of someone else; the player asks about one person at a time, the first opinion about that person that holds is used, and what was heard is kept on that person's card. Opinions can be biased or wrong. A person who refuses to talk gives none.
- **The case board shows only what the player has earned.** Parts already uncovered (title and what was learned), the question of the rank that is open now, and one hidden slot ("???") for everything after it. The number of parts is never shown. A later rank's question MUST stay unseen until the part below it is uncovered, because that question is built from what the earlier rank found.
- `characters` lists who the player can be (the detective or an ally). Only ones marked `ready` can be picked; the first ready one is picked by default.
- Only the full bust (the first ending) uncovers a rank's part. Parts are saved apart from the game save, so losing one rank never wipes the others.
- `npm run validate` checks each rank story on its own, at its own rank's grid size, and requires every rank to have a part and the case to have a `closing` once `rankStories` is used.

## 8. Quality checklist

A case is not done until every item below passes. Items marked (auto) are checked by `npm run validate` and the tests. The rest need a playtest.

**Every puzzle**

- [ ] (auto) Zones or sightings alone allow 2 or more grids
- [ ] (auto) With the statements, exactly 1 grid and 1 set of liars fit
- [ ] (auto) Solvable by deduction at or below the preset's technique level
- [ ] Statement wording is clear enough for the target age to read aloud

**Every case**

- [ ] (auto) Plays at all 4 presets
- [ ] (auto) Full bust is reachable on the default clock without informants
- [ ] Every liar has a motive the player can learn by the end
- [ ] Every scheduled event is shown as a rumor before it fires
- [ ] The verdict screen explains every lie
- [ ] A playtester at each age group finished it, and the Inspector run took 30 to 60 minutes

## 9. Tech standards

- TypeScript, with the UI in Svelte 5, built with Vite into one `dist/syndicate-ledger.html` that runs offline.
- Game rules live in `src/engine/` and `src/game/` as plain TypeScript. UI components only call them and never hold rules of their own.
- Vitest for tests. The solver, generator and validator MUST have tests.
- Playwright end-to-end tests MUST play every case to its full-bust ending at all four presets, and check each screen for serious accessibility problems.
- Progress is saved in the browser's local storage. No accounts, no server.
- `src/engine/` MUST NOT depend on `src/ui/`.
- Zones MUST be shown with thick borders and a pattern as well as a color, for colorblind players.
- Everything MUST work by keyboard and by touch, down to phone width.
- A case MAY have a walkable 3D town, described as data in `cases/<case-id>/town.json` (places, doors, where people stand and walk, cameras). The town is for PC screens and is a second way in: every lead, the case board and the accusation MUST stay reachable from the evidence board, which keeps the keyboard, touch and phone rule above. Walking costs no clock time. `npm run validate` MUST check the town against its case.
- A town MAY list story shots in `town.json`: short scripted camera shots with a caption, each tied to one moment (a lead opens, a lead is solved, a timed event fires). A shot plays once, MUST be skippable, MUST last 2 to 8 seconds and MUST NOT carry information the evidence board does not also show.
- Spoken lines are shown as comic bubbles beside the speaker's face. A line has a voice (speech, calm, thought, shout, whisper, nervous, suspicious, lying) that sets the bubble's outline shape, colours and lettering; every voice MUST differ in shape or outline style as well as colour. A caught liar's lines always use the lying voice and portrait. Bubbles MUST NOT carry information the text does not, and screen readers get the speaker and a verb ("Tip whispers"). Voices are set in `src/ui/voices.ts` and in the case file.
- Every change goes through a pull request that runs the tests and validates every case.

**Scene briefs**

A new grid lead does not have to be written field by field. The author gives a scene brief (`SceneBrief` in `src/game/scene.ts`): the thing on the table ("harbor key log"), the story around it, the people (most important first), the times, the rooms (surveillance), the one fact the lead must reveal (a person, a time and a value) and who speaks. `npm run draft-lead -- scene.json` words the title, intro and fact from that brief, using the cast's names and the case's unit, and prints a lead to paste into the case file. The key fact becomes an anchor, so the generated grid always agrees with the fact text. Links, liars, `hard` and `pointsTo` pass through unchanged. The puzzle is still built by the generator, fresh each game. Only ledger and surveillance scenes are supported so far.

**Riddles**

A cipher lead may be told as a riddle (`riddle: { people, noun }`): each place of the code is a person, and the digit is their number, so the clues read "Kane Hollis’s berth number is 3" or "Meena Selvi’s berth number and Tip Callahan’s berth number add up to 11". The player gives each person a different number from 1 to N+1, so one number is left out. The statements, the lies, the grades and the single answer are the cipher's own, and links to and from a riddle name the person too. A riddle needs as many people as the biggest rank has places, the people must be in the cast, and the noun is one lowercase word (`npm run validate` checks all three). A riddle carries no `message`.

**Language (9b)**

The game reads in Tamil first, with English kept as a switch. The switch is NOT on the start page: the player finds it under Settings (⚙, on the start page corner and in the game's top bar) (Guha, 2026-12-28). The choice is saved in the browser; a new player whose browser puts Tamil first opens in Tamil. The page reloads when the language changes.

- Story text: any `Text` in the case file or town MAY carry `ta`, the Tamil version, as one line or a `{ crime, friendly }` pair. It is written for a Tamil reader (address forms, register, setting), not copied word for word. A line with no Tamil reads in English.
- Tamil is drawn with Noto Sans Tamil (open font license), bundled for Tamil letters only, so the game stays one offline file. Every font list in the game ends with it before the generic family. In Tamil, headings put it first, letters are never spaced apart, and lines get more height.
- Screen labels live in `src/ui/i18n.ts` and the per-screen files in `src/ui/labels/`: English under `en`, Tamil under the same key in `ta`, read with `ui(key, vars)`. EVERY label MUST have Tamil (a unit test fails otherwise), so no screen shows English in Tamil mode. Clock words follow the language too ("இரவு 10 மணி", "நாள் 2").
- The language MAY be changed only up to the Junior part. Once the Junior part is uncovered, the switch is greyed out with a note, and it opens again when the whole case is closed (Guha, 2026-12-28).
- Generated clues (witness statements and link clues of every puzzle kind) are worded in Tamil by `src/game/textTa.ts`, with the grammar in `src/game/tamil.ts`: case endings join the word the way Tamil joins them (கேனை, மீனாவுக்கு, கிடங்கில்), times read "இரவு 10 மணிக்கு", days and months in Tamil. A word not in Tamil letters takes its ending after a hyphen ("Kane-ஐ"). A screen label marks the ending on a placeholder, `{name:acc}`, `{time:loc}` and so on, never as a fixed "-ஐ".
- A lead MAY set `numerals` (`tamil`: Tamil digits ௦–௯ place by place; `old`: the old numerals with ௰ ௱ ௲) when its exhibit is something written the old way, such as a clerk's hand-kept ledger. In Tamil its numbers are drawn that way with a number key beside it; the puzzle and its answer are unchanged, and the answer is still typed in 0–9. Only ledger and decode leads may set it (the validator checks). The old fractions and நாழிகை are in `src/game/tamilNumbers.ts` for the calendar and fraction puzzles.
- Calendar puzzles keep time the Tamil way (`src/engine/almanac.ts`): `tamilDate` moves a circled day through the Tamil months (சித்திரை is month 1; the exhibit prints that year's month lengths), and `nazhigai` turns நாழிகை from sunrise (24 minutes, 60 to a day) into a clock time. They replace the English wall calendar and, at Detective and Chief, the time-zone wristwatch. A decode puzzle with a Tamil telling is worded again from its data in Tamil (`src/game/decodeWords.ts`); the others still show the engine's English until they get one.
- Word answers are Tamil: the `uyirmei` cipher (`src/engine/uyirmei.ts`) writes a Tamil word as row-column places on the Tamil letter chart (`src/engine/tamilLetters.ts`: 12 உயிர் across, 18 மெய் down, the 216 உயிர்மெய் where they meet; row 0 is the vowels alone, column 0 the consonants with the dot), each row moved on by a badge number. The chart is shown beside the puzzle, with each row's and column's sound in Latin letters in English, and the answer is typed on an on-screen Tamil keyboard laid out like the phone keyboards (vowels left, consonants right, grantha letters at the bottom; after a consonant the vowel keys turn into vowel signs and the dot, and turn back once the letter is made), or on the player's own keyboard. The keyboard always offers every letter, so it gives nothing away (Guha, 2026-12-28). The answer is the Tamil word in both languages. A lead's `words` pool for it is Tamil words of 3 to 12 letters (the validator checks). A later puzzle quotes the answer by the row number of one of its letters (க is 1). It replaces the English letter-shift cipher in Case 1 at every rank.
- The clerk's day book (`daybook`, `src/engine/daybook.ts`) is the twin ledger written with the Tamil accounting signs: ௷ வரவு (money in, added), ௶ பற்று (money out, taken away) and ௸ மேற்படி (the same amount as the line above). The genuine copy is the one whose money in less money out divides by 11. The generator makes sure the signs matter: the plain sum of the genuine copy does not divide by 11, and neither does the ௸ amount, so skipping it breaks the total. English words the signs as "in", "out" and "as above"; in Tamil the signs are shown with a key. The answer is a number, so links and carried numbers work as for the twin ledger. ௹ (rupee) is not used, because Case 1 counts in dollars.
- Each case lists the Tamil forms of the names, rooms and places its clues use under `tamilWords`, and Tamil units under `unit.ta`; a stakeout's `watchers` take `ta` too. In Tamil the cast show their Tamil names everywhere. A link's `story` wording and a fact's `says` are used in Tamil only when they carry `ta`.
- `npm run validate` MUST check every `ta`: right shape, written in Tamil letters, the same `{placeholders}` as the English. It prints how many story lines have Tamil so far.

## 10. Decisions and change log

**Decisions (2026-11-12)**

- Numbers mean cash in ledger grids and room numbers in surveillance grids.
- Case 1 has 4 leads.
- Chief tells the player a range of liars instead of hiding the count.
- Version 1 is one complete story. More cases and a daily puzzle come after it is proven fun and the UX is solid.

**Change log**

| Date | Change |
| --- | --- |
| 2026-12-28 | Tamil accounting signs: the three Tamil-numeral ledger copies of Case 1 (L3b, I1, C2b) become the clerk's day book (`daybook`), written with ௷ வரவு, ௶ பற்று and ௸ மேற்படி in Tamil, with the signs in the number key. Shipped puzzles regenerated (section 9b). |
| 2026-12-28 | Tamil letters: the five scrambled-word puzzles of Case 1 (J3a, LS2, L4, I3c, C1) become the உயிர்மெய் letter-chart cipher with Tamil answers, typed on an on-screen Tamil keyboard; each lead's word pool is now Tamil (drafts for Guha to check). Shipped puzzles regenerated (section 9b). |
| 2026-12-28 | Calendar puzzles: every wall-calendar puzzle in Case 1 is now a Tamil daily sheet calendar (`tamilDate`), and the time-zone puzzles at Detective (L2a) and Chief (C4c) become a watchman's and a duty clerk's நாழிகை almanac (`nazhigai`), with new intros. Both read in Tamil when the game is in Tamil. Shipped puzzles regenerated (section 9b). |
| 2026-12-28 | Tamil number layer: old ledgers write their numbers in Tamil digits or the old numerals (௰ ௱ ௲) in Tamil, with a number key. Case 1: Junior's fish market cash book, the twin ledgers at Detective, Inspector and Chief, and Kane's crate count (old numerals). Old fractions and நாழிகை are ready for the next puzzles (section 9b). |
| 2026-12-28 | Generated clues read in Tamil: every statement and link clue of every puzzle kind, with Tamil case endings and clock words. Case 1 gets a Tamil word list for its 15 people and 9 places (drafts for Guha to check), Tamil units, and Tamil names on screen; screen labels join endings to names (section 9b). Lead titles, moments and decode exhibits are still English until the writing pass and the Tamil puzzle families. |
| 2026-12-28 | The game is renamed நிழல் கணக்கு (Nizhal Kanakku, "the shadow ledger"). The name shows in Tamil in both languages; the English game adds its reading and meaning under it. Save keys and file names keep the old name so saved games carry on. Ranks read in Tamil too: இளம் துப்பறிவாளர் (Junior), துப்பறிவாளர் (Detective), ஆய்வாளர் (Inspector), தலைமை அதிகாரி (Chief, ages பெரியவர்கள்). Dated change-log rows that had landed in the Action costs table are moved back here. The name is set in Tiro Tamil italic (open font license): நிழல் rises out of the dark with a slanted shadow, கணக்கு stands lit over a gold ledger rule; it stays the same in every case. Under it, one small tag per case replaces the "Case file 01" line: the open case shows where it happens and a one-line teaser; cases to come show only their number and "soon", with no hints. |
| 2026-12-28 | Every screen label has Tamil: board, puzzles of every kind, status bar, sound panel, pop-ups, ally hints, accusation, verdict, lost case, help, tips, notebook and town. Labels sit in per-screen files under `src/ui/labels/`. Clock words, lead windows and the clock tower read in Tamil. The language locks once the Junior part is uncovered, until the case is closed (section 9b). Story, clues and puzzle wording are still English until the Tamil writing pass. |
| 2026-12-28 | Tamil looks right: Noto Sans Tamil bundled (Tamil letters only, about 56 KB for four weights), added to every font list and to the town's sign painter, taller lines and no letter spacing in Tamil, long Tamil words wrap inside the rank cards. |
| 2026-12-28 | Tamil first, English as a switch: a language switch under Settings (⚙), story text can carry a Tamil version (`ta`), screen labels move to `src/ui/i18n.ts` (start page first), and the validator checks Tamil text and counts how much is written (section 9b). |
| 2026-12-27 | The town loads lighter and draws in fewer goes, looking the same: the 3D people are packed smaller (`npm run pack-models` turns the masters in `assets/models` into the game's copies, so the game file drops from 36.7 MB to 24.4 MB), and repeated street props (lamps, bollards, barrels, crates) and alike pieces of each building are drawn together. |
| 2026-12-27 | Props far off from the street (benches, nets, and other still props with no light or motion) are drawn as one box in their average colour past 30 m, and built again as they come near. |
| 2026-12-25 | Five field-work decode puzzles from Guha's suggestion list, each tied to a story moment through the lead's own people and objects: the safe lock (multi-rule keypad with divisibility), the informants (knights and knaves with a two-faced one from Inspector up), the gangway crossing (bridge and torch), the fire fuse (burning ropes) and the crate sweep (minesweeper, pure deduction). Any decode lead can now name its people (`decode.people`) and reword its exhibits and question as the story's things (`decode.scene`). No Case 1 lead uses them yet |
| 2026-12-25 | The sealed box at Chief's full bust also holds a brass lodge key tag, Room 12 (Case 2's red herring), and Ilango's word now reaches every jetty in Port Calder, the river ward's too (Case 2 is set in Port Calder's river ward) |
| 2026-12-25 | Case 1 leaves four deliberate loose ends for Case 3 and three side tasks that carry forward (Case 2 plan). Chief's full bust finds a sealed box in the dusk ship (the Kite's seal, a pressed blue flower, a ferry ticket from up the coast, a tin locked with a four-digit dial); Devaraj leaves an unopened letter for "Kumar, Office 9"; the trust's audit was ordered by a note from Office 9; Selvi says she locks her tally hut at nine, and her tally sheet (a Chief look-alike in place of the oar rack) is marked "sealed 10 pm, S.M."; Cole's locker also holds an envelope of cash and a pawn ticket. Wrong arrests no longer call the person innocent. New `mark:carry:` marks reach later cases (section 2d); cloud saves keep both copies' marks |
| 2026-12-24 | Shree Anandhi's face is laid from a reference photo Guha supplied (with the person's agreement), as Selvi's is: `scripts/touch-up-glb.py shree` (photo at `assets/characters/shree-anandhi-face.png`), then her views and portraits are drawn again. The script's photo fix takes `head_above` for a model that stands on y = 0. Nothing changes in play |
| 2026-12-24 | Selvi Murugan's face is laid from a reference photo Guha supplied (with the person's agreement), as Nevethitha's and Kavya's are: `scripts/touch-up-glb.py selvi` (photo at `assets/characters/selvi-murugan-face.png`), then her views and portraits are drawn again. The script's `specks` can now take the photo's skin colour (`specks_photo`). Nothing changes in play |
| 2026-12-26 | Parthiban, the marine surveyor at the heart of Case 2, joins from Guha's finished 3D model. He is built and ready for Case 2 and is not in Case 1. His model is the first to come with its own skeleton and moves (a walk and a run): the town plays them instead of made-up steps (`src/town/clipRig.ts`), keeps each step in time with the ground, hands over from the walk to the run above jogging pace, lets the arms hang at rest, and still turns his head and shows his feelings as everyone else does. `python3 scripts/make-glb.py <model> <cast id> --rigged` keeps such a model's skeleton and moves and only shrinks its pictures. His body views and expression portraits are drawn from the model |
| 2026-12-24 | Two people join from Guha's finished 3D models. Selvi Murugan (the "Dhnaya" model), the dock clerk, is a new honest witness at Inspector and Chief: she stands on the quay, greets the player and gives opinions on Crane, Vex and Kane, but holds no statement in any lead. Shree Anandhi (the "RJ Shree" model), the evening host on Port Calder radio, is built and ready for a later case and is not in Case 1. Neither came with drawn art, so their four body views and seven expression portraits are drawn from the models (`scripts/figure-viewer/views/shoot-views.cjs`) |
| 2026-12-04 | Case kit template (engagement build PR 9, rules E1 and E4): docs/CASE-KIT.md lists what a new case supplies and `npm run kit -- <case file>` prints, per rank, the homes, decoys, payoffs, toys, rumor spots, keepsakes and torn objects its town has, and what is still missing. `npm run validate` now also fails when a lead with a door has no home object or no payoff mark in any rank (Case 1 passes). Nothing changes in play |
| 2026-12-04 | Piece-together and the keepsakes satchel (engagement build PR 8, rules E2, E3 and E6). A clue object may have 2 to 4 torn `pieces` and a `joined` line. In the close-up the pieces lie shuffled (the same shuffle every time, never already right) and the player picks two to swap until they read right; when they do, the joined line goes into the Notebook once and the save keeps the id in `pieced` as a record. It is flavour: no answer, no clue the puzzle needs, and the validator checks the piece count and that pieces and joined come together. A **keepsake** is a fourth kind of town object (`kind: keepsake`, a look and a line): the player pockets it with E, it leaves the street, a line goes into the Notebook, and it sits in the satchel (button or the I key) with its line. The save keeps `keepsakes` as a record. A keepsake pays nothing, touches no lead and no clock. Case 1 has three torn objects (the Gazette scraps, Meena's cash box, Ilango's berth book) and four keepsakes (a gull feather, a festival button, a brass whistle, a lighthouse postcard) |
| 2026-12-04 | Objects for every lead and decoys (engagement build PR 7, rules E1 to E3): every puzzle now names its home (rule E1). A lead's `home` is a clue object, a door or a building; a step of a chain takes the home of the lead it belongs to unless it names its own, and the puzzle page shows one line, "Comes from: ...". `npm run validate` fails if any puzzle of any rank has no home, or a home that is not in that rank's town (a decoy never counts as a home). Case 1 now has a home object for every main lead of all four ranks (6 at Junior, 4 at Detective, 4 at Inspector, 4 at Chief; side leads point to a building), written as what is seen and never what it means, with no answers (E2). A clue object may be marked `decoy`: a look-alike that belongs to no puzzle, found like a clue, whose Notebook line says it is nothing to do with the case. Inspector has one decoy a lead and Chief two (the count is still open for Guha), Junior and Detective none. Nothing is lost by not looking (E3): the inputs a puzzle quotes are on the puzzle page whether or not the object was found
| 2026-12-04 | Payoff changes (engagement build PR 6, rules E3 and E4): when a lead is solved, the town shows it. A `payoffs` list in `town.json` puts a small mark beside a lead's door: a police seal, a lantern or crime-scene tape. The first time the player is back in the town after a solve, the mark pops in and one line of town colour shows for a few seconds; the save keeps the ids in `payoffsSeen` only as a record. A mark follows the lead its door opens in that rank, and is left out where the door opens none. Nothing waits on a payoff: it changes no puzzle, clock, proof or Notebook. `validateTown` checks each payoff's door, look, ranks, caption and ground. Case 1 has six |
| 2026-12-04 | Background music switch: the sound menu has a "Background music" checkbox, and the N key flips it. It turns off the generated music and the pressure tick only; the sound bed (sea, gulls, rain) and the effects keep playing, and M still mutes everything. The choice is saved in this browser with the other sound settings (older saved settings count as on). No change to puzzles, the clock, saves or proofs |
| 2026-12-04 | Toys and rumor spots (engagement build PR 5, rules E3 and E6): two more kinds of town object. A **toy** (the harbor bell, the old winch, the tea stall's tip jar) makes a sound and swings or turns when used (E), shows a line of town colour, and pays nothing: it saves nothing, touches no lead and no clock. A **rumor spot** (dockhands at the nets, a watchman and a carter, clerks by the harbor office, deckhands on the quay) lets the player overhear the rumor of one timed event, in the town's voice. It says exactly what the case board's Rumors list says and only while the board would say it, so it can never tell more: nothing at Junior (no clock), nothing once the event has come, and nothing for an event a rank hides (Chief's unwarned events). A rank story has its own events, so a spot can name a different event per rank (`eventFor`) and is left out where the story has none. `validateTown` checks toy looks, sounds and lines, and that each rumor spot names real events. Three new generated sounds: bell, crank and plink |
| 2026-12-04 | Town objects core (engagement build PR 4, rules E1 to E3): a case's `town.json` can list `objects`, each tied to one lead (`lead`) and, if wanted, to some ranks (`ranks`). In the town the player walks up to one, presses E, and gets a close-up they can turn over, zoom and light with a lamp that shows faint writing. The first time, one line goes into the Notebook (what was seen, never what it means); the save keeps the ids in `found` only as a record. Case 1 has three for the Detective: Meena's cash box (L1), the dock gate tag (L2) and Crane's private ledger (L4). An object gives inputs and flavour, never an answer, and nothing waits on it: every lead is solved the same with or without looking, and the Notebook line is a courtesy. The close-up uses flat drawings until 3D objects exist. `validateTown` checks the object's lead, door, look, ranks, ground and text. The other ranks and the other leads get their objects in PR 7 |
| 2026-12-04 | Music and sound bed (engagement build PR 3, rule E7): the game now plays its own music and a bed of sound, chosen by `moodFor` in `src/ui/mood.ts` from the screen, the case clock and the time left. Moods: harbor day, harbor night, desk (puzzles and the board) and a quiet one (title and end screens); a soft drone and sparse plucked notes on a five-note scale (Mohanam). Sea always, gulls by day, rain at night where the town has rain, and a ticking under the music in the last 8 story hours before the sailing (never in Junior, which has no clock). Junior is always the bright harbor mood with no rain. Moods cross-fade over a few seconds. The sound menu has Music, Sound bed and Effects sliders and a mute (M). All of it is generated by the game, so there are no audio files and no credits to add yet; the clock-tower strike and licensed tracks come later. No change to puzzles, the clock, saves or proofs |
| 2026-12-04 | Land beat (engagement build PR 2, rule E4): closing a lead plays a stamp and, when a liar was exposed, a short sting, and the closing card shows a red CLOSED stamp and the exposed liars with a "caught lying" label. A solved step of a chain plays a page turn. On the board a solved lead is pinned, and a red string joins it to the solved leads it had to wait for. Sound and motion only: no change to puzzles, the clock, saves or proofs. Reduced motion shows the stamp and string without animation. The liars shown are only those the player had already marked correctly to close the lead |
| 2026-12-04 | Puzzle sounds (engagement build PR 1): the game makes its own cues (tick, ink, erase, flip, thud, chime) with the Web Audio API, after the first click or key press. A chime plays when a move finishes a row or column that holds every number once (zone sums are left out so a chime never confirms a sum at ranks that show no mistakes). A sound button in the top bar sets the effects volume, and M mutes. Nothing changes in puzzles, the clock, saves or proofs. `assets/audio/CREDITS.md` starts the credits list |
| 2026-12-04 | Engagement rules E1 to E8 added as section 1b, with the plan in docs/ENGAGEMENT-PLAN.md. Decisions: toys pay nothing and keepsakes carry quiet rewards; the close-up view may use flat drawings until 3D objects exist; the ticking Pressure music starts 8 story hours before sailing and never at Junior; the plain board game gets the sound and Land beats (build PRs 1 to 3) while objects stay a town feature |
| 2026-12-02 | Random side-lead help: each game picks one side lead per rank at random (`sideHelps`); only that one pays its favors or hours back when solved. The others stay optional and pay nothing. The payment line is no longer shown on a side lead's card, so the player can't tell which one helps. Older saves without `sideHelps` pay as before |
| 2026-12-02 | Accusation tries are shared across the whole game: 3 in every rank (`accuse.tries`), not per person. A failed try against anyone costs one; with none left, everyone is locked and the case is lost. The people cap (`accuse.people`) is kept, but with 3 tries it is never reached. The panel and the Help text say "tries left in all" |
| 2026-11-30 | Time of day, part 8: the plain path. The case validator now plays each rank's main leads in order with the real rules (costs, windows, events), waiting whenever a window is shut, and fails if that does not finish (or, at Detective, leaves fewer than 3 spare steps; other ranks at least 1). Case 1: Detective 3 spare, Inspector 4, Chief 3. The playtest pathway doc has a new section on when to start each lead, per rank, and what drifting costs |
| 2026-11-30 | Time of day, part 7: the harbor clock tower. It stands on the Harbor office with a lit face on all four sides, its hands the game clock and a red mark at the sailing hour. A new door at its foot (`goto: "clock"`) opens the timetable board: the time, hours to sailing, open and shut shops, who is away, every lead's window (hidden Chief windows included) and a Wait until button for each hour a lead opens. Inspector's scribe's watch and Chief's shift clock now say to check the time against the tower, and Chief's clocks-reset event leaves the tower's clock alone. The town validator checks the tower's building and that a clock door has a tower |
| 2026-11-30 | Time of day, part 6: four new time events, each with a rumor on the board and each skipped when the lead is already started or solved. Detective: Tip moves his lockbox to the ship at 10 PM on Day 2 (L3 +1 step). Inspector: the ice crew washes the office cups at 6 AM on Day 3 (I2 +1 step) and the side witness takes the morning ferry at 6 AM on Day 3 (IS1 +1 step). Chief: Ilango hands the berth book to Mano's courier at 10 AM on Day 3 (C3 +1 step). The plan's other costs (a favor, a lost pointer, a closed side lead) are left out for now, so all four use the existing extra-cost effect |
| 2026-11-30 | Time of day, part 5: lead windows for Inspector and Chief. Inspector: Crane's bill needs the night clerk (6 PM to 6 AM), the ice house office is quiet in the afternoon or at night, the scribe's watch is for copy house hours (8 AM to 6 PM) and the roster lockbox opens after he goes home (6 PM to 6 AM). Chief: Crane's safe is for the night while he is on board (10 PM to 6 AM, hidden), Ilango's berth book is for office hours, and the duty office roster is for after the 10 PM shift change (hidden); the letter has no window. A `hidden` window stays off the board until the player has found the lead shut once. The straight path through each rank still fits, except that Chief waits one step before the duty office |
| 2026-11-30 | Time of day, part 4: lead windows (Detective). A puzzle's `window` says when it can be started; outside it the player waits (spending steps) or, with a `talk` line, pays 1 favor. Detective: Meena's calendar needs the Fish hall open (6 PM to 2 PM), the gate hut the night shift (10 PM to 10 AM), Tip's keypad while Tip is away (2 to 6 PM and 10 PM to 6 AM; the lookout boy lets you in for a favor), the cup at Warehouse 9 at night, and the berth cabinet in office hours (8 AM to 6 PM). The Fish hall now keeps hours and Tip is away in the afternoon. Following the leads straight on loses one step to waiting before Tip's keypad, which a side lead can fill. The validator checks windows. Inspector and Chief windows come next |
| 2026-11-30 | Time of day, part 3: shops keep hours and people keep a day. A building's `hours` (ranges of the hour of day, `[22, 6]` runs past midnight) shut it outside them: its windows go dark, its workers go home and a CLOSED sign hangs on it. A person's `schedule` puts them at another spot, or away from the street, at stated hours, and they cannot be talked to while away. Both apply only on a time-of-day clock; Junior's town has no clock, so everything is open and everyone is at their usual place. Case 1: tea stall 5 AM to 10 PM, harbor office 8 to 6, Crane Shipping 7 to 7, marine supplies 6 to 6, the tailor, flower, cycle, bike, suit and atelier shops 9 to 7; most people are away overnight, Meena in the afternoon, Vex by day, Karunakaran from 8 PM to noon, Ilango outside office hours. No lead door has hours yet, so no lead is blocked by the clock (lead windows come next). The town validator checks hours, schedules, their spots, and that no story shot looks at someone who may be away |
| 2026-11-30 | Time of day, part 2: on a time-of-day clock the 3D town takes its hour from the game clock (6 PM Day 1 is dusk-lit evening, the night steps are dark, 10 AM is full daylight), so the town, the status bar and the board always show the same time. Case 1's own town `time` moments are gone; a case with no time-of-day clock keeps them. Junior's town stays in friendly daylight. A side lead that pays hours back (Detective's LS1) moves the clock, and so the light, back |
| 2026-11-30 | Time of day, part 1: the case clock can be a real clock (`start`, `stepHours`, `steps`). Case 1 opens at 6 PM on Day 1, a step is 4 hours and the ship sails at dusk on Day 3 (the 2 AM tide at Detective, held by fog); the board, help, lead costs and verdict show story hours. Lead costs and event steps are unchanged |
| 2026-11-27 | Chief plays its own story, "The inside leak": four leads (C1 Mano's payment slips, C2 the phone log, C3 Ilango's berth book, C4 the patrol times), its own proof and endings, and Franklin Mano as an unseen mastermind. Chief's shipped puzzles are the new C1 to C4 |
| 2026-11-27 | Devaraj Selvam is renamed Devaraj Kumar (Sgt. Devaraj Kumar), which also removes the shared surname with Thenmozhi Selvam. The cast id stays `dex` |
| 2026-11-27 | Deva is renamed Devaraj Selvam (Sgt. Devaraj Selvam) in every line the player reads. The cast id stays `dex` |
| 2026-11-27 | Dex is renamed Deva (Sgt. Deva Okafor) in every line the player reads. The cast id stays `dex` so saved games and art files keep working |
| 2026-11-27 | Chief gets its own briefing (setup and opening scene with Kavya) and a closing scene after the full bust: Devaraj Kumar admits he passed the roster and moved the patrol times an hour on purpose. His fate stays open |
| 2026-11-27 | Capt. Ilango Thangaraj, the harbormaster, joins the cast and the town at Chief only. Franklin Mano's art (silhouette faces, calls-and-letters image) is stored for the later cast entry |
| 2026-11-27 | Cast members can carry `ranks` (shown only at those ranks) and `unseen` (no town figure, no faces) |
| 2026-11-27 | Deva's Detective opening line about the festival chest gains a tell ("Ask who gains. I can't say more than that."); it stays true and only hints |
| 2026-11-27 | Wording only: Capt. Karunakaran is the captain of the ship that sails at dusk on Day 3 (was harbor pilot); the baker is named Umer and the dock hand Bharath in link clues |
| 2026-11-27 | Cast rules: a case may have a `mastermind` above the `boss`, the cast limit is 5 to 11 non-allies, and a town person can be limited to certain ranks with `ranks` |
| 2026-11-27 | Chief voices: Devaraj and Ilango get Chief-only greetings and opinions (about Crane, Mano and each other, all honest and hint-only); Lin adds a quiet Inspector aside that the patrol column on page forty looks written twice, an easy-to-miss hint for the Chief "roster an hour off" discovery |
| 2026-11-28 | Decode engine (code family) added as a standalone engine: book cipher, phone keypad, numeric-key shift, date shift, check-digit forgery and safe dial, each with its own unique-answer check. Not in any lead yet |
| 2026-11-28 | Guess-and-feedback puzzles added to the decode engine: Bulls and Cows terminal code, smudged-keypad PIN and a balance-scale fake bar (known lighter, or lighter-or-heavier at higher ranks). Each is built until a brute-force search leaves exactly one answer |
| 2026-11-28 | Decode leads: a lead of type "decode" (with `decode: { variant }`) has no witnesses or statements; the player reads the exhibits and types one answer. Level follows the rank (1 to 4). A decode lead takes no links yet and cannot be quoted by another lead. No Case 1 lead uses it yet |
| 2026-11-28 | Calculation puzzles added to the decode engine: torn receipt, stopped watch across time zones, cooling cup, cell-tower triangulation on a street grid and rigged dice. Each answer is plain arithmetic over the exhibits and the check fails if the rule gives no answer or several |
| 2026-11-28 | Grid puzzle added to the decode engine: a nonogram lock plate (5, 6, 8, 10 cells a side by rank). The player shades the grid by clicking cells; the finished grid is the answer. Built only if a search finds exactly one picture that fits the clues |
| 2026-11-28 | Decode leads can be linked. A decode answer can be quoted by a later lead (a digit of a number answer, or the length of a word in a word answer). A decode lead of type shift, dial or book can carry two numbers from earlier leads (`links` with `use: "key"`): the shift key's first two digits, the dial's first two turns, or the first word's page and line. The exhibit words each as a pointer back ("the 2nd digit of the answer to ..."). A pick is kept only if reading either carried number wrongly gives a different answer |
| 2026-11-28 | Story words for decode leads. A decode lead may carry `decode.words`, a pool of capital-letter words (3 to 12 letters, at least 6, none twice) from its own story. A shift cipher hides one of them, a book cipher points at them, and a keypad puzzle spells them, so answers read as part of the investigation instead of generic words. The case validator rejects a bad pool |
| 2026-11-28 | Detective plays its own four leads, all decode puzzles, with the same ids, facts and proof as before: L1 Meena's wall calendar (date, the cash box PIN), L2 the dock's visitor book (book cipher), L3 Tip's payment lockbox (safe dial) and L4 the harbormaster's private ledger (shift cipher). Each lead after the first carries two numbers from the one before, quoted by digit, word length or letter place. Solving L3 exposes Tip (`flagsOnSolve`). The Nevethitha-leaves and wrong-mark nudges stay with the Inspector and Chief leads; Detective's own event is a page cut from the visitor book (+1 hour on L2) |
| 2026-11-28 | Ranks link through story facts. A decode lead's link may be a fixed story number (`fact`, with `from: "@story"`) instead of an earlier answer, because the rank below's puzzles are made fresh each game and may not exist yet. A date puzzle can now carry its circled month and day. Detective's L1 calendar carries the plate door number (CS-9, so 9) and the 4 coins Tip carried at 9 PM, so the circled date is 9/4 |
| 2026-11-28 | Inspector plays its own four decode leads, ids I1 to I4: I1 Crane's alibi dinner bill (a torn receipt), I2 the cup in the ice house office (cooling, with a clock that runs fast), I3 the phone tower log of the copy house (cell-tower triangulation) and I4 the copy house lockbox (smudged keypad). Each takes two carried numbers: I1 the prices of its first two items from two story facts (the fare beside the last ledger entry, the tip on the back of page forty), I2 the degrees lost an hour and the minutes the clock runs fast, I3 where the first tower stands, I4 two of the smudged keys, each quoted by digit from the lead before (a digit of an answer with a space, like "15 24", is quoted with the space skipped). I3 exposes Tip (`tip-exposed`) and I4 completes the full bust. Rules that keep each lead honest: a rank-3 receipt's torn price is 12 or more and not a round ten (so its answer has two digits to quote), the other towers alone never settle a triangulation, and the two keys on a smudged pad differ. Two numbers of one puzzle come from two different places in the earlier answer when it has two that fit. Inspector has its own endings and proof; its doors in the town are the fish hall, ice house, boathouse and net loft. The case file's old witness leads at Inspector are kept only as test fixtures. Detective's shipped puzzles are rebuilt for the new link picking |
| 2026-11-28 | Chief plays its own four decode leads, keeping the ids C1 to C4, the proof (Mano needs C1 and C3, Crane C1 and C2, Vex C2) and the ending: C1 Mano's letter and the broker's clock (time zones: a stopped watch still on the broker's port time, the real hour in Port Calder), C2 Mano's payment slips (the one forged serial; the rule counts every 2nd digit a carried number of times and divides by a second carried number), C3 Ilango's berth book (book cipher at the largest size, with its own story words) and C4 the roster drawer in the police house (safe dial; its fact is that page forty is one hour off the real roster, a hint that never proves who changed it). C1 takes two story facts from the Inspector's lockbox (the two zones, which differ); C2 to C4 each carry two numbers from the lead before. Time-zone and forged-serial puzzles can now carry two numbers. Chief builds in milliseconds, so it now plays fresh puzzles each game like every other rank. The old Chief witness leads are gone from the game |
| 2026-11-28 | Three memory-distortion puzzles join the decode engine (no lead uses them yet, none carry numbers): the altered receipt trap (`twin`: two copies of a ledger differ in one line by two swapped neighbouring digits; the genuine copy's total divides by 11, and the answer is the true amount on the altered line), the false anchor (`anchor`: three people claim a crate count, one shouting; the weigh-ticket minus the empty truck divided by one crate's weight is the answer, and no claim equals it) and the unreliable narrator's alibi (`offset`: the witness's watch is wrong; the harbor bell fixes a steady shift at Junior and Detective, a watch that gains or loses at a steady rate at Inspector and Chief; the answer is the true time as four digits) |
| 2026-11-28 | Optional side leads. A lead with `side` stays off the board until the player accepts an offer (an offer's id is a flag once accepted; an offer may cost 0 favors), is never part of the main chain, the proof, the endings or the "leads solved" count, has no door in the town, and pays a reward when solved: favors and/or hours back on the clock. Case 1 has three, the first uses of the memory-distortion puzzles: Junior JS1 (Meena's two ledger copies, the altered receipt trap, pays 1 favor), Detective LS1 (Kane's crate count, the false anchor, costs 1 hour, pays 2 hours back) and Inspector IS1 (the witness's watch, the unreliable narrator, costs 2 hours, pays 1 favor). Declining the offer leaves the lead hidden for the rest of the game. Chief has none yet |
| 2026-11-28 | Two confusion puzzles join the decode engine: the red herring ledger (`mirror`: one clerk writes every amount as a palindrome and one entry under that name is not, a forgery that changed only its last digit; other clerks' entries are noise, some palindromes too; the answer is the amount before the forgery) and the reverse-psychology lock (`opposite`: the code is the opposite of the owner's birth year, which comes from "turned N in year Y"; the plate says whether opposite means each digit made up to 9, the year turned upside down, or both; a marriage year is the decoy; flip modes only use years made of 0, 1, 6, 8 and 9). Case 1 gets two more side leads with them: Detective LS2 (Kane's locker, opened by Kane's offer after L3, pays 1 favor) and Chief CS1 (the berth fee ledger, opened by Ilango's offer after C1, costs 2 hours, pays 1 favor). The Stroop keypad needs its own screen and comes later |
| 2026-11-28 | Three profiling puzzles join the decode engine (no lead uses them yet, none carry numbers): the lazy PIN (`pin`: someone builds each weekly PIN from the last in one fixed habit of at most two steps, add a number to every digit, shift round, reverse or swap neighbouring pairs; every habit that fits the list is tried and the puzzle only stands when they all give the same next PIN), the Benford fraud detector (`benford`: honest books lead with a 1 in 25 to 36 of 100 entries and the count never rises as the digit rises; exactly one branch breaks that, too flat at Junior and Detective, two counts swapped at Inspector and Chief; the answer is the number of entries in its book) and the prisoner's dilemma (`dilemma`: two men each take what is best for himself whatever the other picks; the one outcome neither would change, with a strict gain needed to switch, gives the years they serve together; 2×2 at Junior and Detective, 3×3 at Inspector and Chief) |
| 2026-11-28 | The framing-effect headcount joins the decode engine (`framing`, no lead uses it yet): one witness says what share of a crowd walked out, the caretaker says how many were still in their seats, and neither is the crowd. The crowd is the number who stayed divided by the share who did not leave, and a loud witness shouts a number that is not the answer. The question asks the crowd at the start (Junior, Detective) or how many walked out (Inspector, Chief). The subliminal single-frame puzzle stays parked with the audio and media work |
| 2026-11-28 | Fixed story facts are listed again for the player. A clue that leans on a fact from the rank below (Detective's L1 on the plate number and Tip's 4 coins at 9 PM, the first lead of Inspector and Chief likewise) used to point at something only the finished rank's game still held, so a player who started the next rank fresh could not find it. The board now lists them under "From your notes" with the rank they came from, and the evidence sheet shows them too, even before any lead is solved. A saved game made before a lead was added to the story gets fresh progress for it when it loads, instead of failing on the board |
| 2026-11-28 | Two story-tied swaps on the main line, each keeping its fact and place in the chain. Detective L3 is now Tip's weekly lockbox PIN (the lazy PIN, `pin`): the player reads Tip's habit from three earlier PINs and types next week's. Inspector I1 is now the two copies of Crane's order book (the altered receipt trap, `twin`): one line in one copy has two neighbouring digits swapped and the copy whose total divides by 11 is the true one. Both carry two numbers: the PIN's first two digits, and the leading digits of the ledger's first two lines (which both copies share; the altered line is never one of them). Reading either wrongly gives a different answer. Solving L3 still exposes Tip (`tip-exposed`) and I1 still points at Crane. Shipped Detective and Inspector puzzles are rebuilt |
| 2026-11-28 | Three more optional side leads, the first uses of the framing, dilemma and Benford puzzles (each opened by an accepted offer, costing nothing to accept, never part of the proof, endings or "leads solved"): Junior JS2 (counting the festival crowd, `framing`; Nevethitha offers after J3; costs 1 hour, pays 1 hour back), Inspector IS2 (two men in two rooms, `dilemma`; Cole offers after I3; costs 2 hours, pays 1 favor) and Chief CS2 (the harbor trust branch books, `benford`; Dr. Lin offers after C2; costs 2 hours, pays 1 favor). Case 1 now has eight side leads in all. The Stroop keypad and subliminal frames stay parked |
| 2026-11-28 | Case files. From Detective up, the board has a "Case files" drawer holding the findings of the rank just below, listed by lead title only. A player who missed or forgot a clue can pay favors (the current rank's own, which reset every rank) to bring it back, and has two choices: one page for 1 favor (that lead's finding) or the whole file for 2 favors (every finding still in the drawer, offered only while two or more are left). Bought findings join the case notes with a "From the case file" tag and are kept in the save (`recovered`). Nothing is replayed, solved results and endings never change, side leads are never in the file, and the facts a rank's clues lean on stay listed for free in the notes. A Chief has only 2 favors, so the whole file takes everything |
| 2026-11-28 | A rank build no longer fails a seed when a decode lead cannot quote the answer before it (a date or triangulation answer with no digit in range, or two smudge keys that must differ coming out equal): it rebuilds that earlier decode lead from another seed, up to 12 times. This lifts direct build success from about 92-95% to 100% of 200 seeds per rank at Detective, Inspector and Chief; shipped seed 0 is unchanged. New section 2d in this rule book describes decode leads, side leads and case files |
| 2026-11-26 | Added riddles: a cipher lead can be told about named people and a noun ("berth number") instead of digit places (section 7) |
| 2026-11-26 | Added scene briefs: `draftLead` and `npm run draft-lead` turn a place, a thing, people and one key fact into a lead (ledger and surveillance) (section 7). Thenmozhi Selvam added to the cast and made the 6th seat of the shared leads |
| 2026-11-26 | Every puzzle after the first in a rank carries 2 or 3 link clues, mostly from the puzzle just before it (section 2c): more links in Case 1's Junior, Detective, Inspector and Chief leads, decoys at Detective and Chief, "add up" clues, and a two-step person clue (`valueFrom`) in Junior's whisper puzzle. Fresh builds try more link picks and, when needed, a new answer. |
| 2026-11-26 | Word cipher: a cipher lead may carry a `message` (capital letters, one per place of the code). Each letter is moved on by the digit of its place, the screen shows the scrambled scrap and what the player's digits read so far, and the lead's fact names the decoded word. Case 1 Junior's ice house lock hides TIPS. |
| 2026-11-26 | The first puzzle of each rank is no longer a tutorial: it is a `hard` lead with a liar (Junior J1, Detective and above L1), keeps more grids open after the sums (`minBase`), and carries a story number (an `anchor`) that its fact text names (Junior: Tip's 4-coin bag at 9 PM; later ranks: Vex's $3k bag at 10pm). |
| 2026-11-24 | New puzzle type, the stakeout (section 2): place one watcher in every district of a map, none in a shared row or column, none touching. Case 1 Junior has it as J4 "Who stood watch?" (at the Boathouse), quoting J1 and J3; the map, the lead and the later Junior leads were renumbered (map is J5, lock is J6). Detective, Inspector and Chief are unchanged. |
| 2026-11-23 | Linked clues (section 2c): puzzles within a rank quote each other's answers. Case 1 Junior (J2 to J5), Detective, Inspector and Chief (L2 to L4) have link clues, with an Evidence panel to look back at solved answers. Proposal and options: docs/LINKED-PUZZLES.md |
| 2026-11-23 | Fresh puzzles each game: Junior, Detective and Inspector build their own puzzles in a worker with the seed saved in the game; Chief and any failure use the shipped puzzles. Seed 0 is the shipped case |
| 2026-11-23 | Story-worded link clues (the "clues" layer): a link's `story` words it through the case, in both tones. Case 1's links have one |
| 2026-11-22 | Meena is now a finished 3D model from an image-to-3D tool (scripts/make-glb.py, src/town/glbFigure.ts), with a skeleton added at load. She walks, idles, turns her head and shows each feeling on her own face (brows, lids, mouth) in a conversation. Others keep the picture-built figures until their models arrive. |
| 2026-11-20 | The town's people are 3D now: each is built from Guha's four body views (scripts/make-figures.py), walks with swinging arms and legs, sways and breathes while standing, turns their head toward the detective, and in a conversation turns to face you, wears the expression portrait of their latest line on their face and shows it in their body (leaning in when angry, looking down and away when caught lying, and so on). The conversation panel moved to the right so their face stays in view. |
| 2026-11-20 | Renamed Juno Park, Rosa Diaz and Mara Quill to Nevethitha Rajan, Meena Selvi and Kavya Narayanan everywhere (ids `nevethitha`, `meena`, `kavya`) and swapped in their new art: all seven faces, the Junior faces, and the 3D town figures. |
| 2026-11-16 | Rank handovers: a rank story may have a `handover` (a short scene shown after its part is uncovered, plus one carried object that appears in the next rank's case notes) and an `opening` scene on the next rank's briefing. Lines can be conditioned on `rank`. Case 1: the CS-9 lock plate carries Junior into Detective. The carried object is shown, not yet usable as proof |
| 2026-11-16 | Case 1 Junior plays its own story ("The friendly face"): five leads (cash book, timeline, network, map, then a code lock as a two-step finale: closing the map lead offers to go straight on to the code lead via `then`). Town doors may name a lead per rank (`leadFor`). Junior culprit is Tip. |
| 2026-11-16 | Dialogue depth: all 7 faces for every Case 1 person (Guha's art), a face and tell per line, greetings that change with what the player did, opinions asked about one person at a time and kept on cast cards, words spoken one by one with pauses and stress (section 7) |
| 2026-11-16 | Added the timeline lead type: put the moments of the night in order from witness statements, with the same one-answer, lies and no-easy-path rules as the grids (section 2). Case 1 has no timeline lead yet; one is played in a test case by the end-to-end tests |
| 2026-11-16 | Map puzzles (engine only): a timeline whose answer must be a walk along the corridors of a floorplan |
| 2026-11-16 | Cipher puzzle engine (code-cracking from witness statements), with the same one-answer and no-easy-path rules; no screen yet |
| 2026-11-16 | Cipher leads are wired into the game: a code screen, partner and forensics help, tips, a witness leaving, rank-by-rank difficulty and validator checks |
| 2026-11-16 | Map and network leads are wired into the game: a lead can be `"map": true` on a timeline, or `"type": "network"`, with screens, partner and forensics help, tips, rank-by-rank difficulty and validator checks |
| 2026-11-16 | The case board no longer shows how many parts there are: "N parts uncovered" and a single hidden slot for the rest (section 7) |
| 2026-11-16 | The case board no longer lists every rank's question up front: it shows the parts uncovered so far, the question of the open rank, and hidden slots for the rest, so the story takes shape rank by rank (section 7) |
| 2026-11-16 | Ranks open in order, Junior first. The start page shows the case so far (parts uncovered, the question of each part still hidden, locked ranks) and a character pick; only the detective is ready. A full bust shows the part it uncovered and which rank it opens (section 7) |
| 2026-11-15 | Rank stories: each rank plays its own story around the case's main crime and uncovers one part of it; the case closes when all four parts are uncovered, with any character. Case 1's current story is its Detective story and the other ranks play it too until their own stories are written (section 7) |
| 2026-11-15 | Accusation limits grow with the grid: Inspector allows 4 different people and Chief 5 (2 tries each); Junior (4 people, 3 tries) and Detective (3 people, 2 tries) are unchanged (section 3) |
| 2026-11-15 | The start page is now only for new games. Returning players with a saved case see a Welcome back page (rank, leads solved, hours and favors left) with Continue case and Start a new case; starting over asks them to pick a rank again. |
| 2026-11-15 | Chief now plays 7×7 grids on the Inspector clock (no more −1 hour). Every lead gains a 7th person (Capt. Karunakaran Velu, the harbor pilot, a new honest witness), a 7th row, and camera grids a 7th room (Crane Shipping). The 7×7 opening ledger starts with 7 cells filled in so it stays at the opening grade (sections 2, 5, 6) |
| 2026-11-14 | Added a What now? button to the latest game: on demand, it shows what the player can do on the current screen and what to try next (the same hint logic as the 5-minute idle tip, plus the list of options). Never gives a number away (section 9) |
| 2026-11-14 | Added a case notebook to both the latest game and v1: a Notebook button opens a side panel to jot down suspects, clues and lies, saved in the browser as you type, with a "Stuck? Try this" list of tips. v1 is still built from its original commit with only this added (section 9) |
| 2026-11-15 | Fixed a hole in the witness-leaves event: when Nevethitha left, L2 could end up with more than one answer at Junior and Inspector. The camera footage now shows just enough cells to keep exactly one answer (section 3). Added 100% unit coverage of the engine, game rules, town rules and UI helpers, enforced in CI (section 9) |
| 2026-11-14 | Made the case notebook richer: a ready-made case sheet, an Alibi line, and grouped how-to tips (the grid, where to start, statements, favors, accusing) (section 9) |
| 2026-11-14 | Added hard accusation rules: proof from solved leads, 3 people and 2 tries each (Junior 4 and 3), refused innocents stop cooperating (+1 h), a case-lost ending that wipes notes and reveals nothing (sections 3, 7) |
| 2026-11-14 | Added in-game help (the ? button or the ? / H key on every screen): how to play, the chosen rank's rules and how to think at that rank, the case's lead order, clock rumors and cast without spoilers, and controls. After 5 minutes with no key, click or tap, a corner tip says where the player is and what to do next; it points the way without giving numbers away and doesn't cost stars (section 9) |
| 2026-11-14 | Added comic dialogue bubbles with per-voice outlines and colours, face portraits that follow the trust meter, and a greeting line per cast member (section 9) |
| 2026-11-13 | Added story shots to the town: scripted, skippable camera shots with a caption that play once when a lead opens, a lead is solved or a timed event fires (section 9) |
| 2026-11-12 | Added an optional walkable 3D town for PC (prototype for Case 1): leads open from doors, people stand and walk in the harbor, cameras switch by moment. The evidence board stays the full, touch-friendly way to play (section 9) |
| 2026-11-29 | Every rank plays lead chains (section 2d): Junior's leads are chains of two, Inspector's of three or four, Chief's of three or four, and every side lead is a chain of two; Inspector climbs from level 3 to 4, Chief stays at 4. The Inspector mark discounts moved to each chain's first puzzle |
| 2026-11-29 | Took the phone keypad extra (LX1, "Meena's cash box: a number on the lid") out of Case 1; Detective now plays chains instead of extras (section 2d) |
| 2026-11-28 | Trail chains: eight Detective extras in chains of two, `mark:` flags that carry into the next rank and make its leads cheaper (section 2d); starting a new case at another rank straight after a win no longer breaks |
| 2026-11-28 | Detective trail extras: four quiet side leads after the main leads (LX1-LX4), new `timetable` and `pattern` decode variants, silent payoffs through flagged opinions (section 2d) |
| 2026-11-12 | Moved the UI to Svelte 5 with no change to rules or saves; added end-to-end and accessibility tests (section 9) |
| 2026-11-12 | Built v1. Event times are start or end of a day; events can't hit a lead that's already started; Nevethitha can be tracked down for 1 hour + 1 favor; added Dr. Lin Abara and Officer Cole as allies; the boss is shown as an ordinary suspect |
| 2026-11-12 | Added surveillance (rooms) grids; Case 1 cut to 4 leads and a 12-hour clock; Chief gets a liar range; v1 scope set to one story |
| 2026-11-12 | First draft of the rule book and Case 1 brief |
