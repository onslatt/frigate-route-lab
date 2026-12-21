# Frigate Route Lab

Open `index.html` in a modern browser. The site is self-contained and has no package dependencies or network requests. For static hosting, keep the contents of this directory together and serve `index.html` at the desired site root. The model runs locally. Served pages use a background worker for trials. Opening the file directly uses the same simulation in short batches on the main thread.

**Experimental US-stage model.** The results describe this implementation. No emulator traces have been used to establish timing accuracy. Do not treat the output as a measured game probability or a validated ranking of speedrun strategies.

## First run

1. Press **Play** to watch Perfect Ace’s 25-stop 00A route. The default is invincible, seed 123. **Preset** switches routes immediately. Save edits first. **Reload** restores the selected preset. **All six** loads the T4 → T5 → T1 → T2 → T3 → T6 example.
2. The map opens on **All decks**. Tick **Follow Bond** to centre the camera on Bond. The initial scale depends on the available screen space. Changing decks keeps the zoom. Pan is limited to the part of the map outside the view. On phones the preset sits in the header and the route editor, log and results are below playback. Untick it to restore the overview. Choosing a deck manually turns following off. Screen right is negative Z, down is positive X. Scroll to zoom around the cursor, drag to pan and use Fit to reset. Decks group floor geometry by height. Purple rings mark hostage exits. Light mode is the default. Tick **Dark mode** beside **Follow Bond** to switch themes. The browser saves the theme when local storage is available. Select Tiles to see polygon boundaries. Hover on an actor for its setup ID.
3. Choose **Create Custom Route** by the preset selector to start with an empty map. Save your edits first. Click a walkable floor to append a waypoint. Shift-click places one beneath an actor. Click a stop’s dot to select it. Drag it onto a floor to relocate it with all actions intact. Move also supports click-to-place. Zoom in before dragging empty space to pan. The arrows change stop order. Set **Arrive at** in mission seconds. Clear the field to use the original travel duration, or set travel to zero for automatic speed. Add intermediate stops around corners or doors.
4. Choose **+ Kill** or click a guard at the selected stop. Change the target with the Kill dropdown. Clear targets appear first. Sight marks visible targets on other decks with amber rings. **Run settings → Shots per new kill** defaults to three. Each kill or miss has its own editable **Shots** field (1–50). Older files without shot counts use three per kill and one per miss. Select head or chest for the death pool. **Sight** shows clear shots from the selected waypoint to current guard positions. **Fire on approach** starts a burst as soon as the target is visible on the way to that stop. Put it first, optionally after a gun switch. Wait advances the mission clock.
5. Edits restart playback. Use +1 for another seed. The time slider re-simulates from the start to seek. The event log shows the latest 200 events. An asterisk on a running hostage marks the offscreen travel model.
6. **Save route** prompts for a filename and downloads JSON including all stops, actions, seed and run settings. Import restores it. Keep this file with your CSV. Browser reload clears unsaved edits and results.

## Video presets

Choosing a preset sets difficulty, the batch time target and the intro checkbox. Seed, pace variation and prior pauses stay under your control. The displayed times and failures refer to the clips. Each simulation calculates its own boat return and independent hostage outcomes. Individual guard IDs, hits, bursts and timings are estimates. The two failed attempts can succeed in a trial.

| Clip | Planned taker order | Distinguishing features | Seed 123 return |
| --- | --- | --- | ---: |
| 00A 1:03 Perfect Ace | T5 → T4 → T2 → T3 → T1 | Moving PP7 bridge lure, engine defuse, late bug | 63.33 s |
| 00A 1:03 Engine room, failed | T5 → T6 → T2 → T3 → T1 | Descend into the hold and cross the engine room before defusing | 63.70 s |
| 00A 1:00 Failed escape | T5 → T4 → T2 → T3 → T1 | Moving PP7 bridge lure, faster lower deck | 60.50 s |
| SA 0:57 Perfect Ace | T3 → T2 → T5 → T4 → T1 | Early bug, Phantom on the return climb, bridge taker last | 57.60 s |
| SA 0:54 2.3 Strategy | T1 → T3 → T2 → T5 → T4 | Wound T1 in the intro, finish him after the bug, keep the defuser out on return | 54.43 s |

Every preset includes a **Wait 1.5s** action between the pipes after the engine bomb (B2). Edit the wait at that stop to try a quicker warp or a slower one. The game clock, guards and hostages keep moving. Imported routes keep their saved actions.

The reference times above use seed 123 and default settings. Travel times are calibrated to enter the boat during the second shown in each clip. Other seeds, delays and route edits can change that crossing. The clock runs on for the remaining hostages.

**Engine room** opens with nine D5K shots into the deck. The ammo counter drops from 20 to 11 between roughly 3.1 and 4.4 seconds. On the return it drops from 20 to 17 outside the bridge, then to 13 at T1. The results screen shows 47 shots and nine kills. The route estimates intermediate targets and firing positions. The two corridor bursts at G10 and G16 continue wide if the target has moved. With seed 123 G10 is out of sight, so the route fires 47 rounds and records eight kills.

**T1 wounded in intro** starts T1 as a mobile guard investigating the boat. Frigate’s `ai_2` switches a wounded taker to the ordinary guard list. His starting target is an estimate. G0 and G2 witness the injury. The intro is an initial condition, with no cutscene replay, noise or matching RNG state. The 0:54 clip shows 72 shots in total and 10 rounds left in the opening magazine. We assign 10 rounds to the intro and plan 57 during play after shortening T4’s burst to one shot. The post-bug burst is estimated at four rounds each for G2, G0 and T1, from just before pad 66 to keep the corridor visible. Guards can move out of sight or block shots. In CSV, `intro` marks this starting condition and `H1FirstHit` is zero. The actual kill must still pass sight and obstruction checks. H1 stays captive through the death animation and fade.

## Perfect Ace’s 00A route

The supplied Japanese-version video (PXSUzdggAqQ) shows 41 rounds fired and nine kills on the results screen. The US and Japanese Frigate setup files agree on the placements used here. The firing positions, targets, individual shot counts, watch dwell and leg times are estimates from the footage. The preset follows floor paths between those positions. The PP7 burst and the T4 attack fire on the move. All four presets that encounter T4 use one lethal shot with **Fire on approach**. The engine-room route bypasses him. Imported routes retain their own shot counts.

| Stops | Plan |
| --- | --- |
| 1–4 | Fire four PP7 rounds into the deck while crossing under the bridge to draw G0 and G2 away. Switch to the silenced D5K and fire two single misses on the descent. |
| 5–10 | Shoot T5, T4 and G24, then equip the defuser and mark the engine bomb. |
| 11–18 | Fire four Phantom rounds near the stairs, wait at the pipe gap, return upstairs and use the D5K on G11, G10, T2, T3 and G8. |
| 19–21 | Equip the tracker, throw from the outside landing and head back to the bridge. |
| 22–25 | Use the Phantom on T1, mark the bridge bomb and return to the boat. Leave H6 captive. |

With seed 123, G11, G10 and G8 are out of sight when Bond returns. The model skips their bursts, leaving 31 shots and six kills. The fifth escape occurs at 91.03 seconds. Results reports how many trials reach the threshold by boat return and by the chosen target time. Other seeds can change the encounter timing, interrupt shots and produce different escape times.

## Map and obstacles

Bond defaults to white with a black outline. At overview scale the dot stays at least 11 pixels across. Collision checks still use the 30-unit radius from `bondview2.c`. The centre cycles through red, orange and yellow during gunfire and turns grey during watch pauses. The active waypoint number appears in mint. Click Bond’s swatch below the map for eight colours or **Custom colour** to use the system picker. Only the centre flashes when Bond fires. The browser remembers your choice when local storage is available. The route uses grey dots with translucent mint stops underneath the guards. Hover over a stop or exit for its label. Hover over a door or prop to inspect its setup index.

The extractor reads the 29 door records and their bound pads from `UsetupdestZ.c`. As in `init_pathtable_something` and `setupDoor`, the named STAN tile determines the room when it contains the pad. The simulator then checks whether the door's vertical bounds overlap standing space above that floor. Seven records fail this check. Placing them on the closest deck by elevation introduced false obstacles, including setup prop 108 between H2 and H3 and prop 105 in the return corridor after the bug throw. The exterior doors at either end of that corridor remain functional.

Faint solid outlines show 59 oriented setup boxes for consoles, desks, chairs, radios, crates and the engine. Five dashed outlines use estimated dimensions from model radii for the four deck weapons and helicopter, which lack placement boxes. Static footprints remain in place for the entire run. The model does not simulate prop destruction or exact mesh collisions.

Bond’s centre must clear solid props and wall corners by 30 game units. The planner tests the whole segment and the editor rejects stops inside that clearance. The central pipe warp has a narrow exception at the two facing edges. It models a line through the gap, without simulating the input technique. Bond takes a short sidestep when space allows and can brush past guards in narrow gaps. Guards still block one another and hostages. Bomb actions use standing positions beside the consoles.

## Doors and gunfire

The stage supplies each door's acceleration, braking, speed cap, opening limit and hold time. The 21 active hinged doors swing away from the approaching actor. The vertical door uses a clearance threshold. Bond approaches automatically and waits for space to pass. Door delays are added to travel time. On wide screens a close-up follows the moving door. Use 0.25× or step through the first upper door around seven seconds. Doors close after the hold interval when the area is clear.

**Cycle gun** selects the silenced D5K, unsilenced PP7 or Phantom without a watch pause. The model assumes these guns are available and omits reloads and draw animations. Each targeted shot checks sight again. The first hit interrupts a taker and the final hit kills. An obscured target interrupts the burst. PP7 shots are spaced ten ticks apart and automatic rounds four ticks apart.

**+ Miss** offers three options. **Fire wide** chooses a random horizontal direction. **Floor here** fires down at the stop. **Floor on approach** times the burst to finish near arrival, using Bond's current location for every shot. Put it first or immediately after an initial Cycle gun. An earlier arrival action delays the burst until Bond stops. Floor shots create noise without a horizontal near miss. Older saves retain their original actions and coordinates. Reload **00A · 1:03** for the revised opening.

### Bridge lure

The **1:00** preset deliberately includes a four-shot PP7 lure for strategy testing. The fourth shot reaches G0 and G2 at 3.10 seconds. On seed 123 the guards begin investigating at 3.10 and 3.23 seconds. The bridge shots at those two guards are skipped if they are out of sight on the return.

On the default route, open **Event log** with **Traffic** on, then seek to 3.5 seconds. The four moving PP7 shots have approximate radii of 297, 480, 662 and 837 game units. At the fourth shot, G0 and G2 are about 754 and 727 units away in 3D. Both investigate the main deck shot position. With seed 123 the fourth shot reaches both at 3.20 seconds. G0 reacts at 3.20 and G2 at 3.43 because their scripts wake at different times. Both are away from the bridge at waypoint 21. Their IDs play no part in the hearing test.

The live Noise value belongs to the firing hand. Following `gunTickNoise` in `gunfire.c`, a shot adds the weapon's increment and applies its cap, then the larger of linear and proportional decay is subtracted. Every active update respects the held item's minimum. Noise carries across weapon changes and decays until the next shot. Menu time freezes it. Only firing triggers a hearing test. Noise × 100 gives a standard listener's hearing radius in game units.

`chrCheckGuardsHeardSound` and `chrGetDistanceToBond` use a strict 3D distance check against the radius times the listener's hearing scale. All Frigate setup scales are 1. Walls and floors do not block sound. The model approximates Bond's eye position at 160 units above the floor and standing NPC positions at 90 units. Offscreen arrivals use pad height. Head bob, animation offsets, weapon handling and variable frame timing can change borderline results in game.

**Traffic** labels the first alert of each pursuit. If sight and sound are both available when a standard guard wakes, sight takes priority. Later shots update his memory without changing the active course or the label. He can get a fresh alert after returning to idle. The sound counter counts pursuits triggered by hearing.

The Frigate setups for US, Japan and Europe each have 16 standard guards (list 2), 19 guards who start deaf (list 5), six takers and six hostages. Deaf guards can still see Bond, witness a hit or react to a near miss. Once activated they switch to standard guard logic. Frigate is in the fogless table in `bgfog.c`. Vision uses each actor’s setup range, with the angle and random detection test from `chrCheckTargetInSight`.

**Cloning** requires bit 0x04 in `GuardRecord.bitflags`. The general guard script tests whether the guard has been on screen and already has a clone. The spawn command in `chrai.c` then requires `CHRFLAG_CLONE`. All 47 Frigate setup records have zero setup flags and the stage script does not enable cloning. The standard guard investigates personally. Changing map zoom or deck cannot change that outcome.

### Guard pursuit

The pursuit check follows `m_RunToBond` in `src/game/chraidata.c`. A running guard tests sight every simulation update (two game ticks). Hearing a shot updates memory while leaving the current course intact. When a new run starts, `chrGoToBond` plots toward Bond’s position at that instant. Ten or more recent observers prevent a new run. A sighting interrupts the run and clears any pending offscreen landing. The guard can attack again if Bond stays visible or pursue after losing sight.

A standing guard sleeps for 14–18 ticks before the next script check. A shot or death also alerts idle witnesses with a clear line of sight within 2,000 game units and 100° either side of forward. The scan tests up to four nearby character slots per update, following `chrlvIterateGuardSeeShotDie`. Witnesses include guards who ignore sound. A near miss can trigger a look around before pursuit. The script chooses one of three lengths. A direct sighting can trigger pointing if the guard faces within 10° of Bond. Hearing alone starts an investigation without a surprise animation.

**Event log** shows the chosen reaction and when firing begins. The simulation follows the decision order in `m_AttackBond`, including clearance checks for side movement, the 181-tick movement cooldown for side runs and moving fire, and the shared walk/run roll. Firing windows come from the standing, kneeling and roll tables in `chr.c`. The attack and recovery use game ticks, so opening the watch freezes them. Guards can still obstruct a hostage during those frames.

The model estimates lateral movement, aim, shot visibility, idle behaviour and pursuit after losing sight. It uses standing eye height and averaged root motion. Guard RNG draws affect later hostage rolls. Compare routes within the same version.

## Watch and gadgets

**In + out** is the combined transition cost on the mission clock. The world continues moving during transitions. Leave the field blank for Auto. **Menu** is extra frozen time, default zero. The item changes halfway through the modeled round trip. Earlier JSON files keep their old frozen seconds as Menu and gain automatic transition time. To model a two-second round trip with no additional menu time, enter 2 in In + out and 0 in Menu.

The game initializes watch speed to 1/1.1, multiplies it by 1.1 per opening and caps it at 1.7 (`bondview2.c`, `trigger_solo_watch_menu`). The model uses the measured +10° round trips from the local research archive `docs/forum_facts_indexed.txt`, lines 846–1008. For zero through six prior pauses those are 218, 204, 188, 174, 161, 148 and 145 ticks. Durations round up to the next two-tick update. Quick pause costs 34 ticks and increments the same counter. Set Pauses before route for openings already performed, with no additional cost. Angle, weapon handling and acceleration loss are not modeled.

Choose Watch → Tracker → Bug throw near the helicopter, or Watch → Defuser → Defuse near the bridge (B1) or engine room (B2) bomb. Purple markers show the tagged objects on setup pads 59, 60 and 61. Action labels mark the intended stop. Successful markers turn green. Check the log for skipped attempts. The tracker assumes an aimed attachment along a clear floor line or an arcing throw from the exterior landing used in the video. There is no ballistic throw or impact model. Defuse assumes auto-aim and checks the 200-unit horizontal and vertical interaction bounds and a clear path. The hostage timer is independent of these markers.

## Traffic and the bridge escape

Traffic draws actor radii and shows offscreen travel as a dashed line and progress arc. The actor occupies its departure point until it can land. Blocked hostage landings flash amber with an ×. Blocked guards still compete for pads and appear in the log. A failed landing resets progress and switches the actor to walking from its old position. The game can start offscreen movement immediately when plotting a route. The 180-tick gate applies to later transitions back into magic travel. The simulator approximates rendered rooms using Bond's room and sight lines.

The escape check uses a strict 500-game-unit 3D distance to the setup pad, independent of walls. Sight to Bond can still trigger reselection. At bridge pad 78 (decimal), H1 can be at (93, 388, −560) while exit 0x91 is at (307, 388, −590). This is about 483 game units away. The floor under the exit is at a different height. Using that floor as the pad height incorrectly prevents this early escape. Magic arrivals use the pad Y. Walking prop height is approximated from floor height. The test suite checks this case without a special H1 rule.

The CSV separates first hit, lethal shot, death clip, clip end, fade start, removal and release. The US fade takes 90 ticks after initialization. A captive checks for removal every 18 ticks in this model because the script resumes when its 16-tick sleep becomes negative. Each hostage’s first random byte, first exit, final exit and number of rolls help explain a slow escape. The CSV also records sound and witness alerts, blocked pads, watch time, door holds, skipped bursts and gadget times.

## Arrival targets

The editor previews the selected seed. Each trial computes the available time when the previous waypoint’s actions finish. For example, reaching a stop at 10.00 seconds and waiting one second leaves 3.00 seconds to hit a 14.00-second target. A quick pause would leave 2.43 seconds. Watch transitions count, but frozen menu time does not.

The required pace is path length divided by available mission ticks. Warnings above 10 and 13.5 map units per tick use the route planner’s thresholds. They do not cap the pace. If the target has already passed, Bond uses the configured automatic speed for that leg. The next target still uses the actual departure time.

Doors, traffic, pace variation and the two-tick simulation step can change actual arrival times. The boat trigger can end the route before Bond reaches the final waypoint. Saved routes retain their arrival targets. Older routes keep their original leg durations.

## Boat return

Frigate’s `ai_10` waits for Bond to leave the rooms containing pads 0x99 and 0x95. Entering the room of pad 0x99 again ends the route, even before the last waypoint. **Back in Boat** in the legend shows the return time in whole seconds. The playback clock and hostages continue so you can see how late the remaining hostages were. Use **By boat return** for the share that reached the escape threshold by the trigger.

## Trials and interpretation

Choose **Run trials**, set the count and target, then **Run batch**. Seeds start at the displayed value and increase by one. Replay the fastest objective or any seed to see where a route gained or lost time. A skipped burst means a target was unavailable or obscured, or Bond had no gun equipped. Review these before treating two routes as comparable.

**Keep comparison** opens side-by-side charts. Run another batch and keep it too. **Compare** reopens saved columns. Choose **Paired bars** to compare two distributions on one axis. Pick a route for the mint bars and another for the pink bars. Hover over a bin to see counts and percentages. Rename a column, load its route or delete it. Comparisons clear on reload. Charts share time bins and use a common scale showing the percentage of all trials in each bin. IQR is the gap between the 75th and 25th percentiles of recorded times.

**Target** counts the fourth escape on SA and fifth on 00A, including ties. A 63-second target means 63.00 seconds. For whole-second targets **With wait** estimates the displayed time if Bond waited to finish until the hostage objective was complete. The US results screen divides the mission timer by 60 using integer division (`front.c`). For 1:03 or faster, Bond must reach the boat and the required hostages must escape before 64.00. Neither measure checks the bug or bombs.

**Wait after route end** measures how long the remaining hostages need after Bond finishes. It is zero when enough have escaped and blank when either event is missing. It appears as `hostageWait` in CSV. Actors can keep moving after the last stop up to the time limit.

Rates include every trial. Time summaries use only recorded times. Each hostage’s own escapes count even if the run misses the objective. For comparisons, use the same settings and seed range. Changing a decision can change the order of later RNG draws.

CSV times are in seconds. The `boat` column records re-entry to the boat. `route` is that same timestamp, or the final waypoint time for a route that ends elsewhere. `elapsed` is simulation end and `watch` is frozen menu time. Pad IDs are decimal in CSV and hexadecimal on the map.

### Escape time and traffic

**Min** is the earliest observed escape on the mission clock in the current batch. **P10** is the time at rank `ceil(0.10 × count)` after sorting escapes from fastest to slowest. With ten or fewer escapes it equals Min. A larger batch can produce a faster minimum.

**Best** is the shortest observed travel duration from release to escape. Click Min or Best to replay the first seed that achieved it. On replay, the hostage strip shows the extra seconds above Best as each hostage escapes. For example, release at 20 s and escape at 37 s gives a travel time of 17 s. With a best travel time of 13 s, that trial's gap is 4 s. **Avg gap** averages these differences across escapes. The CSV stores `HnTravel`, `HnBestTravel` and `HnGap` in seconds. Exit choices and visibility can affect the gap even on a clear path.

**Traffic** estimates time lost to encounters with guards, other hostages and Bond. Open **Traffic breakdown** to see the means. The **?** button explains the terms. The CSV includes the following values for each released hostage, including partial observations at timeout.

| CSV field | Seconds measured |
| --- | --- |
| `HnBlocked` | Unused walking time when another character blocks movement. |
| `HnPadRetry` | Offscreen travel discarded when the destination pad is occupied and walking resumes from the previous position. |
| `HnDetour` | Distance walked on avoidance arcs beyond progress toward the next original waypoint, divided by speed. |
| `HnTraffic` | Sum of the three estimates above. |
| `HnGuardBlock` | Portion of blocked and pad retry time directly attributable to guards. Already included in Traffic. |

Even the fastest trial can include blocked pads. Traffic can therefore exceed Avg gap. These counters omit secondary effects such as altered door timing, a changed exit selection or a new encounter caused by an earlier delay. They cannot predict an exact escape time with guards removed.

Hostage numbers follow setup order and may differ from community naming.

| UI | Hostage ID | Taker ID |
| --- | ---: | ---: |
| H1 | 44 | 1 |
| H2 | 45 | 9 |
| H3 | 48 | 15 |
| H4 | 49 | 22 |
| H5 | 52 | 20 |
| H6 | 53 | 28 |

## Source and limits

The data comes from the supplied GoldenEye decompilation. The Wyst3r/whiteted BizHawk map was a visual reference. No Lua runtime is used. The generated data includes stage geometry and setup information. No ROM is bundled. Review the source material's distribution permissions before public hosting.

| Area | Implemented | Remaining limitations |
| --- | --- | --- |
| Stage | US `UsetupdestZ.c` and `Tbg_dest_all_p_stanZ.c`, 1,844 STAN tiles, 47 characters, 22 active doors, 64 solid props, spawn pad 176, 108 navigation nodes in nine groups. The patrol table is empty. | Height bands can split stairways. Door filtering and prop placement need emulator verification. |
| Routing | Raw STAN flood search, neighbour refinement, group and within-group BFS with ordered backtracking from `padhalllv.c`. Linked tile traversal and riser contraction. | Bond uses smoothed A* legs. NPC speeds use mean root motion from the running clips. Shortcuts, steering, turning, doors and gap clearance are approximations. Extreme travel durations can imply impossible speeds. |
| Collision | Swept circles for walking bodies, occupancy checks on landing, local avoidance and yielding. NPC radius is 20 and Bond's is 30 in game units. Map distances use the level factor 0.44757429. | Bond can brush past guards. Local steering and repositioning are approximations. No full wall-volume or animation-root solver. Congestion can stall a route. Actors remain present offscreen. |
| Guards | Setup lists 2, 5 and 1027, sight angle and probability test, weapon noise accumulation and decay, alert, last known target, pursuit, firing and difficulty-dependent hostage threat timer. | Simplified AI scheduling, tactics, line of sight, noise sampling, near misses, animations and hit reactions. The event log and shot count track guard fire against invincible Bond. No weapon inventory depletion, real ballistics or collateral hits. |
| Hostages | Setup pairs, six-way selector, near-miss surrender branch, 3D pad distance, visibility-based reselection and difficulty thresholds from stage AI. | Release follows the taker’s death clip, 90-tick fade and the next hostage check. Exact AI yields, prop height, offscreen timing and path interactions require calibration. |
| RNG | US `src/random.s` state transition, low-byte selector, head and chest pools from `chr.c`, animation frame counts from `animationtable_data.c`, neck and wall-stagger branches. Separate execution stream for user jitter and miss direction. | Initial state is a chosen seed. The game also draws for loading, animation, idle behaviour, audio and other systems. Draw order and count are incomplete. Two ticks per update replace variable frame deltas. A seed reproduces a model run only. |

## Rebuild and test

From the decompilation root run `powershell -NoProfile -ExecutionPolicy Bypass -File frigate/extract.ps1` to regenerate `stage.js`. Only this extraction step needs the parent repository. Open `checks.html` for deterministic regression checks including the RNG shifts, selector buckets, navigation edges, deck containment on reference runs, timers, replay and batch equality.

For validation, capture matched US BizHawk traces with game timer, delta, RNG state, Bond's tile and position, rendered rooms, door state, character actions, hit reactions, removal, destination selections and objective flags. Compare the first divergent event per trial before using aggregate route rankings. Validate both difficulty settings separately.
