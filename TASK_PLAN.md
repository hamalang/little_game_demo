# Delivery Plan

## Scope and evidence rules

- [x] Preserve a dated US cohort of 20 casual games each for App Store, Google Play, and Steam. Keep the source chart position and screening method with every cohort entry.
- [x] Add individual game records for all 60 entries, including sourced store artwork, concrete core-loop descriptions, positive and negative review themes, sample dates, and limits on inference.
- [x] Select five broad prototype directions and make two original, playable browser games for each. Record the reference titles in the prototype manifest.
- [x] Build the static report app with market/date/genre/search filters, detail and comparison views, source links, an archive selector, and prototype links.
- [x] Add a daily workflow that refreshes rankings and Steam player counts, archives a dated report, and publishes the site through GitHub Pages.
- [x] Publish the first Pages deployment and confirm the live URL and workflow result.

## Work sequence

1. Capture and document the three 20-game cohorts. Complete: research/cohort.json and research/markets.json preserve the dated rank snapshots and screening rules.
2. Research the 60 games. Complete: each market has 20 validated JSON analyses with store and dated player-feedback sources.
3. Build paired playable studies. Complete: 10 browser prototypes cover five selected archetypes and are registered in demo/index.json.
4. Create the report and daily archive pipeline. Complete: the catalog has 60/60 entries and the 2026-12-21 report records 20/20 deep-analysis coverage in each market.
5. Publish and verify GitHub Pages. Complete: Pages is configured for workflow builds, and the first build/deploy run succeeded.
6. Audit analysis quality after publication. Complete: rewrote onboarding, progression, retention, presentation, audience, and review summaries for the 49 less-detailed entries, while preserving the 11 deeper research records and their sourced monetization notes.

## Completion record

Validation: catalog completeness, Python compilation, JavaScript syntax, image-source completeness, git whitespace checks, and a headless browser render passed. The analysis-quality audit confirms all 60 records meet required field lengths and removes repeated punctuation from review summaries. The live page returned HTTP 200 and rendered 60 game cards plus 10 prototype cards. The 2026-12-21 report covers all 60 games (20 per market). First Pages run 50864747714 completed successfully at 2026-12-21 18:04 UTC. Published at https://hamalang.github.io/little_game_demo/.

## Prototype Fidelity Upgrade

The first prototypes are short sketches and several use nearly identical click-to-buy or matching loops. Upgrade all ten into longer, distinct browser demos grounded in the selected top-game references. Match each reference's central controls, turn rhythm, feedback, and progression while keeping original names, art, writing, and code. This is gameplay-mechanic fidelity, not reuse of proprietary assets. Deliver work as two batches of five prototypes; finish and push a batch before beginning the next.

### Batch 1 — first five prototypes

1. **Shelf Sprint** — rebuild around the room-clearing, drag-to-place sorting loop of Tidy Room! / Tidy House. Add object placement constraints, occupied-space blockers, level goals, undo/retry, and at least five authored rooms.
2. **Pantry Parade** — build a bus/queue traffic-jam puzzle based on Bus Fever Party! / Bus Crowd. Add colored passenger groups, vehicle capacity, exit order, blocked lanes, limited moves, and at least five levels.
3. **Pocket Orchard** — make a farming and delivery loop informed by Township / Stardew Valley: plant, wait or accelerate growth, harvest, fill orders, earn coins, and expand the field. Include a clear day/season progression and saved state.
4. **Lighthouse Ledger** — replace the passive counter with a repair-and-design workshop inspired by Cozy Repair / Dressmaker. Give players material-gated repair actions, customer commissions, visible restoration stages, and cosmetic design choices.
5. **Cloud Counter** — make a recognizable clicker/incremental loop informed by Cookie Clicker / Idle Engine Simulator: active clicks, buildings, upgrades, production rates, milestones, and an optional reset-for-bonus choice. Distinguish its economy from Tiny Foundry.

### Batch 2 — remaining five prototypes

6. **Tiny Foundry** — build an idle production/progression game informed by Revolution Idle / Melvor Idle 2, with material chains, unlocks, automated workers, and an objective ladder.
7. **Orbit Pop** — build a short arcade survival/collection game informed by Sled Surfers / Hole.io. Use player-controlled movement, hazards and collectible growth, escalating pressure, round scoring, and a results/retry flow.
8. **Skyline Swipe** — build a territory-drawing and timing game informed by Paper.io 2 / Geometry Dash. Add a claimable grid, exposed trails, moving hazards, safe returns, and readable round goals.
9. **Beat Bloom** — build a lane-based rhythm game informed by Rhythm Tiles / Magic Tiles 3, with notes approaching a hit line, timing judgments, streaks, multiple chart patterns, and a graded song result.
10. **Mosaic Match** — replace basic memory pairs with a number-and-word logic puzzle informed by Meowdoku! / Word Tiles. Provide a small playable puzzle campaign, rule explanation, mistake/move feedback, hints, and progression.

### Batch acceptance gates

- Before implementation, inspect each assigned prototype's two `research/games/` source records and identify reference-supported mechanics. Keep assumptions separate from reported evidence.
- Each prototype must have a complete start, play, win/fail, and retry loop; useful mouse, touch, and keyboard inputs where the mechanics allow; responsive layout; and local best/progress persistence where it improves the loop.
- Use independent prototype tasks for parallel agents; one assigned task per agent. Integrate and review all work before finishing a batch.
- For each batch run `node --check` on changed scripts, `git diff --check`, validate local referenced assets, and run real browser interactions through the primary loop and at least one completion/failure path for every game in the batch.
- Update manifest descriptions and controls to match actual behavior. Commit and push each finished five-prototype batch before starting the next.
