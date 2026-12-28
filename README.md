# Frigate Route Lab

A browser-based simulator for testing GoldenEye 007 Frigate (SA / 00A) routes, lures, and hostage-escape timings.

## Running the App

You can try out the route lab here: https://onslatt.github.io/frigate-route-lab/

## Purpose of the App

The main purpose of this is to simulate hostage escape times accurately to help evaluate alternative strategies. This simulator uses the true collision detection, movement physics and pathing code from the decompiled version of GoldenEye to determine how hostages and guards react to Bond.

You can simulate some existing routes using the presets and then by selecting 'Run Trials'. You can then compare the escape time distributions across strategies.

You can also create a custom route for testing new strategy ideas.


## What the Simulator Does
- **Replays and edits routes on a multi-deck map:** Watch Bond move through the level in a top down view. Compare target times for different strategies. (**Note:** Timings are fairly accurate to in-game time but may not correspond exactly. The tool is best used to compare alternative strats.)
  
- **Models guard & hostage behaviour:** Use the tool to compare how guards react to seeing or hearing Bond across different strategies.
- **Runs single seeds or batch trials:** Step through one seed on the timeline with an event log, or run batches to see how often a route hits your hostage threshold by boat return or by a target time.


## Routes

- **Selecting Routes:** Pick a built-in route such as WR strats or choose 'Create Custom Route' to start from a blank map.
- **Preset Routes** Preset strats generally assume near-perfect movement similar to an ideal run or TAS. For example: perfect cornering, perfect door timing and perfect pipe warp. Add delays or make changes to the route for more realism. 
  - *World Record Routes*: Existing WR routes and some additional runs by Perfect Ace are included as presets.
  - *Alternative Strategies*: To compare alternative routes I then asked Codex to model Frigate as a graph, where distances between vertices were calculated using the simulator. I asked it to propose alternative routes based on minimising the distance traversed (similar to a travelling salesman problem). Alternative strategies listed here had shorter or comparable distances to the WR strats.
- **Custom Routes** You can create custom routes by clicking on the map to create waypoints. Actions can be completed at waypoints, such as shooting, opening the watch, defusing, etc. Actions can also be performed in between waypoints, such as shooting to lure guards.
- **Movement** Bond's movement can either be done using 'realistic physics' based on the game engine, or by manually setting a time you wish to arrive at the waypoint (e.g. when trying to reproduce an existing run).   


## Quick Controls  
- **Playback:** Use **Play**, the time slider, playback speed (e.g. `0.25×`), and **+1** to advance the RNG seed.
- **Map View:** Switch **Decks** (`All decks` or individual floors), toggle **Follow Bond**, or click **Fit** to reset zoom/pan.
- **Route Editor:**
  - Click walkable floor to add a stop (`Shift`-click to place under an actor), drag stops (or use **Move**) to reposition them, and use the arrows to reorder.
  - Set **Arrive at** in mission seconds (or set travel to `0` for automatic speed).
- **Stop Actions:**
  - **+ Kill:** Pick a guard, **head** or **chest**, **Shots** (`1–50`), and optional **Fire on approach**.
  - **+ Miss:** Choose **Fire wide**, **Floor here**, or **Floor on approach** with **Shots** (`1–50`) to simulate noise lures.
  - **Cycle gun:** Switch between the silenced **D5K**, unsilenced **PP7**, or **Phantom**.
  - **Wait:** Advance the mission clock at a stop (sometimes used to add a delay to the pipe warp).
- **Save / Export:** **Save route** downloads a JSON file (stops, actions, seed, and run settings) that you can **Import** later. Batch outputs can be exported as CSV.


## Settings You Can Tweak

- **Seed:** Controls the RNG seed for the current run (defaults to `123`). This controls things like hostage escape points and guard animations.
- **Difficulty:** Switches between **00A** and **SA**.
- **Invincible:** Keeps Bond from taking damage during testing (on by default).
- **Intro (`T1 wounded in intro`):** This implements the 2.3 strategy which injures hostage taker T1 in the intro. This is used on the emulator WR `SA 0:54`.
- **Batch time target:** The cutoff time used when reporting success rates across batch trials.
- **Pace variation:** Adds timing/movement variation across trials. This could be to account for lag or otherwise add realism and more variance to the sims.
- **Shots per new kill:** Default burst size (`3`) applied when adding new **+ Kill** actions (each action's shot count can still be edited from `1–50`).
