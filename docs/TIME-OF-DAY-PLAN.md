# Time of day: plan for Case 1

Status: proposal, docs only. No game code changes until Guha says go.

Goal: some investigations happen by day, some only at night, and missing a moment costs something. One clock drives everything the player sees (town light, who is where, which shops are open, the clock tower) so the tower is a working part of the game, not a decoration.

## 1. What the game does today, and the problem

- **Case clock** (`src/game/state.ts`): `clock: { days: 3, hoursPerDay: 4 }`, so 12 "hours" per rank (Detective gets +2). Leads cost 2 or 3 of them, tips cost 1. These hours are abstract: nothing in the game knows whether it is morning or midnight.
- **Town clock** (`src/town/looks.ts`, `town.json` `time`): a separate story hour that starts at 6:30 PM and jumps forward when certain leads open or events fire, ending at 6:30 AM the next morning. It never reads the case clock.
- **The ship**: the story says it sails at dusk on Day 3 (Karunakaran: "Tide turns at dusk on Day 3"). The engine ends the case at the end of the 12th hour, and the town shows 5:30 AM when the ship sails. Three different answers to "what time is it".
- **People**: NPCs stand in one spot all case. Only Nevethitha leaves (`untilEvent`) and Ilango is Chief-only (`ranks`).

So today a clock tower could only show the town's story hour, which disagrees with the case clock. That is the "cosmetic asset" problem.

## 2. One shared game clock

Make the case clock real time of day. Everything else reads from it.

- **A clock step is 4 hours.** The case opens at **6 PM on Day 1**, the evening Crane reports the theft. Twelve steps later is **6 PM on Day 3, dusk, when the ship sails**. So the existing budget of 12 and every lead cost stay the same; they just mean real hours now (a lead that cost "2 hours" now takes 8 hours of story time).
- New case-file shape, with the old one still read for other cases: `clock: { start: 18, stepHours: 4, deadline: 12 }`. A helper `src/game/clock.ts` turns `hoursUsed` into day, hour of day and part of day.
- **Parts of the day** (what windows, shops and people use):

| Step | Time | Part |
|---|---|---|
| 0 | Day 1, 6 PM to 10 PM | Evening |
| 1, 2 | Day 1 10 PM to Day 2 6 AM | Night |
| 3 | Day 2, 6 AM to 10 AM | Morning |
| 4, 5 | Day 2, 10 AM to 6 PM | Day |
| 6 | Day 2, 6 PM to 10 PM | Evening |
| 7, 8 | Day 2 10 PM to Day 3 6 AM | Night |
| 9 | Day 3, 6 AM to 10 AM | Morning |
| 10, 11 | Day 3, 10 AM to 6 PM | Day |
| 12 | Day 3, 6 PM | Dusk: the ship sails |

- **Time moves only when the player spends it**, as the rule book already says (rule 4: "Time is a choice, not a stopwatch"). Walking, talking and reading notes are free. Solving a puzzle never ticks the clock in real seconds.
- **What reads the clock**: the status bar ("Day 2 · 10 AM · 2 days to sailing" becomes "Day 2 · 10 AM · ship sails in 32 hours"), the town's light and sky, NPC positions, shop hours, lead windows, events and the clock tower. The town's old story-hour moments stay only for the camera shots.
- **Detective's +2**: with a fixed sailing time, spare hours have to mean something in the story. Decided: at Detective rank fog holds the ship 8 hours, to the 2 AM tide the night after Day 3 (one line from Karunakaran), which keeps Detective's +2 steps unchanged. See question 2 in section 9.
- **Junior** keeps its clock off (age 7+). Its story is the festival night itself (its grids already run 6 PM to 12 AM), so the town moves through that evening one lead at a time, never costs anything, and stays brightly lit with festival lamps.

## 3. Shop hours and where people are

- **Buildings get hours**: `hours: [[6, 14], [18, 24]]` on a building in `town.json`. Closed shops pull shutters, go dark and their worker goes home. Proposed: Fish hall 6 PM to 2 PM (night auction to midday, closed in the afternoon); Tea stall 5 AM to 10 PM; Harbor office 8 AM to 6 PM; tailor, suit maker, atelier, flower shop, bike and cycle repair 9 AM to 7 PM; Marine supplies 6 AM to 6 PM; Boathouse watch post always staffed; police desk always open (with a shift change at 10 PM).
- **People get schedules**: `schedule: [{ parts: ['day'], at: [x, z] }, { parts: ['night'], away: true }]`, replacing `untilEvent` over time (`untilEvent` and `ranks` still work). A person who is away cannot be talked to, and the board says where they are if you have learned it ("Tip works the night auction").
- Proposed for Case 1: Meena at the Fish hall in the evening and morning, home in the afternoon. Tip on the Net loft steps by day, at the night auction after 10 PM and at the tea stall in the afternoon. Kane on the day shift at the docks. Vex on the quay at night. Nevethitha on the gate's night shift until she leaves. Crane at Crane Shipping by day, on board at night. Dex at the police desk by day. Karunakaran on his ship, ashore in the afternoon. Ilango (Chief) in the Harbor office in office hours. Kavya, Lin, Cole and Thenmozhi get simple day/evening spots.
- **Validator check**: everyone a lead needs is reachable inside that lead's window at least twice before the deadline.

## 4. Lead windows for Case 1

A window is checked when a lead's first puzzle starts (that is the puzzle that carries the lead's cost). Once you are in, the chain holds, except where a later step is somewhere else, which can have its own window. Outside a window the lead card says when it opens and offers **Wait until then** (spends the steps) or, where the story allows, **Talk your way in** (1 favor).

Main leads open strictly in order (L1, then L2, then L3, then L4), so the choice for the player is what to do with the time a window leaves: work a side lead, buy a tip, or wait. The windows below are set so that a player who plans finishes with 1 to 2 steps to spare, while one who drifts loses 2 or 3 steps and has to cut a side lead or the bonus ending.

### Junior (clock off): story times only
| Lead | When it happens |
|---|---|
| J1 cash book | 6 PM, the chest is filled |
| J2 night of the empty chest | 7 PM to 10 PM |
| J3 who whispered | 8 PM, at the lamps |
| J4 harbor watch | 9 PM, the stakeout |
| J5 where the chest went | 10 PM to midnight |
| J6 Ice house lock | midnight, when the lamps go out |

No waiting and no costs. The town shows each lead's hour.

### Detective: "Who did it?"
| Lead | Window | Why (story) | Planned start |
|---|---|---|---|
| L1 Meena's cash box | Evening, Night, Morning (Fish hall open) | Fish hall is shut in the afternoon | step 0 |
| L2 dock gate (watch, tickets, visitor book) | Night, Morning, before Nevethitha leaves at 10 AM Day 2 | She keeps the visitor book on the gate's night shift | step 2 |
| L3 Tip's money (lockbox in his Net loft lock-up) | Day afternoon or Night, when Tip is away | Tip sits on his lock-up by day | step 5 (side lead LS1 or LS2 at step 4) |
| L4 harbormaster's ledger | L4a cup in Warehouse 9 at Night; L4c berth cabinet in Harbor office hours | The warehouse is empty at night, the office is locked at night | step 8, done by step 11, accuse before dusk |

### Inspector: "How did they hide it?"
| Lead | Window | Why (story) | Plan path |
|---|---|---|---|
| I1 Crane's alibi dinner (Anchor Rooms) | Evening, Night | The night clerk who kept the bill only works nights | step 0 |
| I2 ice house office | Night or Day afternoon | The crew loads ice at dawn and works the morning | step 2 |
| I3 the copy house (scribe's watch, PIN, note, towers) | Day, copy house open 8 AM to 6 PM | The scribe is at his desk | step 4 |
| I4 the roster lockbox | Evening, Night, after the copy house closes | The roster box is in the back room | step 6, then side leads |

### Chief: "Who is behind it, and who is inside?"
| Lead | Window | Why (story) | Plan path |
|---|---|---|---|
| C1 Mano's letter and the broker's clock | Any time | The envelope is in your hands | step 0 |
| C2 Mano's payment slips (Crane's safe) | Night, Crane on board | Crane's office is empty at night | step 2 |
| C3 Ilango's berth book | Harbor office hours | Ilango is at his desk | step 4 |
| C4 roster drawer in the police house | Night, after the 10 PM shift change | The duty office is empty for the handover | side lead CS1 at step 6, then step 8, done by step 10 |

At Chief, some windows are hidden on the board until a person mentions them or the player checks the clock tower's timetable (see section 6).

## 5. Time-based events and what missing them costs

Every event has a rumor first (Detective and Inspector) or is partly hidden (Chief), as today. Existing events keep their steps; with the real clock their times now match their words.

| Rank | Event | When | If you miss it | Status |
|---|---|---|---|---|
| Detective | Nevethitha leaves town | 10 AM Day 2 | L2 needs her: 1 step + 1 favor to track her down | exists |
| Detective | Visitor book page cut out | 10 AM Day 2, unless L2 solved | L2 costs +1 step | exists |
| Detective | Warehouse 9 burns (if you trusted Tip) | 2 AM Day 3, unless L4 solved | L4 costs +1 step | exists |
| Detective | Tip moves his lockbox to the ship | 10 PM Day 2, unless L3 started | L3 can then only be worked at the ship in the afternoon, +1 favor | new |
| Inspector | Anchor Rooms burn old bills | 10 AM Day 2, unless I1 solved | I1 costs +1 step | exists |
| Inspector | The ice house office cup is washed at dawn | 6 AM Day 3, unless I2 solved | I2's cup puzzle loses one pointer (harder), +1 step | new |
| Inspector | The side witness takes the morning ferry | 6 AM Day 3 | side lead IS1 closes, its reward is lost | new |
| Chief | Harbor office resets its clocks | 10 AM Day 2, unless C1 solved | C1 costs +1 step; the tower was not reset, so its timetable still helps | exists, rewritten |
| Chief | Ilango sends the berth book to Mano's courier | noon Day 3, unless C3 solved | C3 costs 2 favors to get it back | new |
| All | The ship sails | dusk Day 3 (2 AM the night after at Detective) | the case ends, last chance to accuse | exists, time fixed |

## 6. The clock tower

- **Where**: on the Harbor office (the harbormaster keeps the port's time), visible from the whole street and the quay. Original low-poly build in the harbor props style, or Guha's own art if he sends a four-sided sheet.
- **Shows the same clock**: its hands are the game clock, so they move only when time is spent, easing forward as the town's light does now. The face is lit at night, it chimes once for every step that passes, and a red mark on the face sits at the sailing hour.
- **Used, not only seen**:
  1. **Timetable board** at its foot: what is open now and next, where the people you have met are at this hour, the next rumored event, and hours to sailing. At Chief this is where hidden windows show up.
  2. **Wait here until...**: pick the next window that opens (for example "10 PM, Tip goes to the night auction") and the clock runs forward to it.
  3. **Evidence at Chief and Inspector**: it is the town's true time. Dex doctored the duty roster by one hour; C4's shift clock puzzle and I3's scribe's watch are checked against the tower, and the "clocks reset" event cannot touch it. This makes the tower part of the proof chain, never optional.

## 7. How this fits lead chains and the rank clocks

- **Chains**: the first puzzle of a chain pays the lead's whole cost and is where the window is checked, as the rule book already says for cost. A later step only gets its own window when it is in another place (L4c berth cabinet). Then the step waits with the same Wait or Talk your way in choice. Steps never cost time on their own.
- **Rank clocks**: every rank keeps its own clock and plays its own 48 hours from 6 PM Day 1 to the sailing, as each rank does today. The Junior to Detective handover scenes stay as they are; only the hour shown on them is set from the clock.
- **Generated puzzles**: windows change when a puzzle is played, never what it contains, so `buildRank`, links and the worker prebuild are unaffected. The worker can use waiting time to prebuild the next puzzle.
- **A lead in progress is protected**: the cost is paid when a lead starts, so starting L2 at step 2 moves the clock to step 4 at once. Today that fires "Nevethitha leaves" and "page cut out" in the middle of L2. With windows, events check the step the lead started at, so a lead begun in time is never punished by its own cost.
- **Favors and tips**: paid tips still cost 1 step. A favor can open a closed place where the story allows it.
- **Validator**: a schedule search over each rank (lead order, side leads, waits) proves (a) a winning path with at least 1 spare step (3 at Detective), and (b) at Detective, the plain path that just waits for every window still wins. Chief is allowed to fail the plain path.

## 8. Save, load and the future backend

- The save already stores `hoursUsed`; the hour, NPC positions, shop states and the tower all come from it, so no new save fields are needed beyond events already fired. Old saves load and land at the right time.
- When the backend from `docs/BACKEND-PLAN.md` arrives, its events table records each spend with its clock step, and cloud saves carry the same `hoursUsed`. Nothing here needs the backend.
- For the reply to Guha: the backend adds login, cloud saves and server-side puzzle building. It does not by itself improve graphics; the town and its art are drawn in the browser, so graphics get better through art and the town code, with or without a server.

## 9. Story rewrites to approve

1. **Sailing time** fixed to dusk Day 3 everywhere (engine, town, rumor text). Case setup changes from "3 days before the ship sails" to "until the ship sails at dusk on Day 3".
2. **Detective's spare hours**: fog holds the ship to the 2 AM tide at Detective rank (one new line for Karunakaran). Decided and built in PR 1. Alternative: keep dusk and turn the +2 into cheaper leads.
3. **Rule book clock table**: "Work a lead: 2 hours" becomes "2 steps (8 hours)". Event messages get times ("by 10 AM", "overnight").
4. **New lines** for L2 (Nevethitha keeps the book on the night shift), L3 (Tip works the night auction), L4 (warehouse at night, berth cabinet in office hours), I1 (night clerk), I2 (dawn ice loading), I3 and I4 (copy house hours), C2 (Crane sleeps aboard), C4 (10 PM shift change).
5. **Chief clock-reset event** reworded so the tower is the one clock that was not reset.
6. **Four new events** in section 5 (Tip moves the lockbox, cup washed, witness's ferry, berth book to the courier), each with a rumor.
7. **Junior**: town moves through the festival evening but stays lamp-lit and friendly.

## 10. Build order (small PRs, one at a time)

1. **Clock core**: `src/game/clock.ts`, the new `clock` shape (old shape still read), status bar shows day, hour and time to sailing, sailing fixed to dusk. Rule book clock section. Tests.
2. **Town follows the clock**: `TownScene` takes its hour from the game clock; story moments drive only camera shots; Junior lamp-lit evening. Screenshots of each part of the day.
3. **Shop hours and schedules**: `hours` on buildings, `schedule` on NPCs, closed shops dark, people away. Validator reachability check.
4. **Lead windows and Wait**: `window` on leads and steps, board chips ("Open now", "Opens 10 PM"), Wait and Talk your way in, Detective data and its story lines.
5. **Inspector and Chief windows** with their story lines and hidden windows at Chief.
6. **New time events** (four in section 5) with rumors and missed-clue nudges.
7. **Clock tower**: 3D build, lit face, chimes, timetable board and Wait here; tie to C4 and I3 evidence.
8. **Schedule validator and playtest pathway** update (`syndicate-ledger/playtest/case1-success-pathway.md`) with planned and drifting paths per rank.

Each PR keeps the game playable; until PR 4 lands, no lead is ever blocked by the clock.
