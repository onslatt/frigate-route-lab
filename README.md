# Frigate Route Lab

A browser-based simulator for testing GoldenEye 007 **Frigate** (SA / 00A) routes, lures, and hostage-escape timings.

## Running the App

Go here: https://onslatt.github.io/frigate-route-lab/

Or just open `index.html` in any modern browser—there are no dependencies or network requests.

## Purpose of the App

The main purpose of this is to simulate hostage escape times accurate to help evaluate alternative strategies. This simulator uses the true collision detection and pathing code from the decompiled version of Goldeneye to determine how hostages and guards react to Bond.

You can simulate some existing routes using the presets and then by selecting 'Run Trials'. You can then compare the escape time distributions across strategies.

You can also create a custom route for testing new strategy ideas.


## What the Simulator Does
- **Replays and edits routes on a multi-deck map:** Watch Bond move through stops, open doors, switch guns, fire shots, plant the tracker, defuse bombs, and return to the boat.
- **Models guard & hostage behavior:** Tracks guard sightlines, gunfire noise radius (for lures like the bridge PP7 shots), deaf vs. active guards, hit interruptions, and hostage escapes.
- **Runs single seeds or batch trials:** Step through one seed on the timeline with an event log, or run batches to see how often a route hits your hostage threshold by boat return or by a target time.

---

## Quick Controls

- **Presets:** Pick a built-in route (`00A 1:03 Perfect Ace`, `00A 1:03 Engine room, failed`, `00A 1:00 Failed escape`, `SA 0:57 Perfect Ace`, `SA 0:54 2.3 Strategy`, or `All six`), click **Reload** to reset it, or choose **Create Custom Route** to start from a blank map.
- **Playback:** Use **Play**, the time slider, playback speed (e.g. `0.25×`), and **+1** to advance the RNG seed.
- **Map View:**
  - Switch **Decks** (`All decks` or individual floors), toggle **Follow Bond**, or click **Fit** to reset zoom/pan.
  - Toggle **Tiles** (floor polygon edges), **Sight** (clear shots from the selected stop), **Dark mode**, and Bond's color (**Custom colour**).
- **Route Editor:**
  - Click walkable floor to add a stop (`Shift`-click to place under an actor), drag stops (or use **Move**) to reposition them, and use the arrows to reorder.
  - Set **Arrive at** in mission seconds (or set travel to `0` for automatic speed).
- **Stop Actions:**
  - **+ Kill:** Pick a guard, **head** or **chest**, **Shots** (`1–50`), and optional **Fire on approach**.
  - **+ Miss:** Choose **Fire wide**, **Floor here**, or **Floor on approach** with **Shots** (`1–50`) to simulate noise lures.
  - **Cycle gun:** Switch between the silenced **D5K**, unsilenced **PP7**, or **Phantom**.
  - **Wait:** Advance the mission clock at a stop (used between the pipes after the engine bomb).
- **Save / Export:** **Save route** downloads a JSON file (stops, actions, seed, and run settings) that you can **Import** later. Batch outputs can be exported as CSV.

---

## Settings You Can Tweak

- **Seed:** Controls the RNG seed for the current run (defaults to `123`). The controls things like hostage escape points and guard animations.
- **Difficulty:** Switches between **00A** and **SA**.
- **Invincible:** Keeps Bond from taking damage during testing (on by default).
- **Intro (`T1 wounded in intro`):** This implements the 2.3 strategy which injures hostage taker T1 in the intro. This is used on the emulator WR `SA 0:54`.
- **Batch time target:** The cutoff time used when reporting success rates across batch trials.
- **Pace variation:** Adds timing/movement variation across trials. For realism and to add a little variance to the sims.
- **Prior pauses:** Allowing for earlier menu/watch pause time.
- **Shots per new kill:** Default burst size (`3`) applied when adding new **+ Kill** actions (each action's shot count can still be edited from `1–50`).
