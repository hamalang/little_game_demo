# Delivery Plan

## Scope and evidence rules

- [x] Snapshot the top 20 qualifying casual games from each market on 2026-12-21: Apple App Store US Top Free Games (retain casual games in chart order), Google Play US Top Free Casual, and Steam's most-played games carrying the Casual tag. Save chart source, capture date/time, position, and source links; treat rank as a dated snapshot, not a permanent fact.
- [ ] Deeply analyze every one of the 60 market entries. Cover core loop, first-session onboarding, progression, monetization, return hooks, art/audio, audience, strengths, weaknesses, and review evidence. Cite store pages and dated player feedback; label interpretation separately. Include store or developer imagery with attribution/source links.
- [ ] Derive a manageable set of genres from the chart entries and select two standout reference games per genre. Build two original, playable browser prototypes for each selected genre in `demo/<genre>-<concept>/`, using familiar mechanics as inspiration while creating original names, art, levels, and code.
- [ ] Build a browsable report app with market/date filters, game detail pages, sourced images, comparisons, research methodology, and links to prototypes. Keep report data distinct from the presentation layer.
- [ ] Add a daily GitHub Actions workflow that captures fresh chart/metric snapshots, writes a dated report and changelog, and deploys the site to GitHub Pages. Make failures visible and preserve prior reports.
- [ ] Verify research coverage, prototype playability, app behavior, scheduled workflow, and Pages deployment. Document run and refresh commands.

## Work sequence

1. Complete and push the research plan and chart methodology. (Complete: `research/cohort.json` and `research/markets.json` record 20 entries per market, original chart positions, dates, and screening rules.)
2. Collect and analyze the three 20-game cohorts in parallel batches, one game per research task; save and push each analysis as it is completed. (In progress: nine analyses are pushed; Bongo Cat is complete locally and queued for its analysis commit.)
3. Synthesize genres and references, then implement and verify the paired prototypes for every selected genre.
4. Build the report application and daily snapshot pipeline around the completed research data.
5. Configure GitHub Pages and scheduled deployment, publish, and verify the live site and next-run configuration.

## Completion record

Record dated evidence links, verification results, workflow status, and the published Pages address here as work completes. Push each completed milestone to `origin/main` as required by `req.md`.
