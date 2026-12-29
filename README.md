# Mamba Metrics — Release Candidate (V2.5 RC6)

Mobile-first, installable dynasty basketball trade calculator for the **Mamba Mentality** fantasy league.

## Status

**V2.5 Release Candidate 6 (December 13, 2026)**, with the unchanged **V1.0 commissioner valuation snapshot (December 12, 2026)**. All seven owner-run phone tests passed and 17 automated regression tests passed. This is a candidate for league release, not a source of live NBA player values.

## V2.5 RC6: Jusuf Nurkić addition (December 13, 2026)\n\n- Added missing Utah Jazz center Jusuf Nurkić (age 32) to search, rankings and trade builder. Entry has a **provisional** 2,600 dynasty value and estimated 23.0 league FPPG. These are NOT part of the original commissioner-approved 303-player workbook; values should be reviewed against the full league scoring data before final publication.\n- Preserved original 303 dynasty valuations, roster rules and draft values; dataset now has 304 entries.\n\n## V2.5 RC4: completed Dyson Daniels trade (December 13, 2026)

- Verified Sleeper Week 8 transaction 1437844491217162240 as **complete**: THE CROWN COLLECTOR received Dyson Daniels; PhoShizzle received Dejounte Murray and Jonathan Kuminga; no draft picks.
- Trade tab now labels this as a verified completed trade and loads the exact 2-for-1 into the calculator with one tap. League Activity displays live Sleeper verification after refresh.
- This is a *trade-status and preset update*, not a revaluation or public fantasy-owner roster table. The original 303-player V1.0 dynasty baseline and all trade math remain unchanged.

## V2.5 RC2: manual injury alerts

- Verified Keldon Johnson right hamstring strain, expected absence several weeks (reported December 10, 2026). Added dated OUT status in player search, selected trades, rankings and shared summaries, plus a visible trade-screen note.
- Alerts are **manual and not live**; verify current status with official injury reports. No player dynasty valuation changes, draft pick changes, or trade formula modifications.

## V2.5 release-candidate checklist

- Seven manual phone tests reported passing: startup/navigation, trades, draft pick entry, saved trade reopening, offline operation, Sleeper refresh, and hidden screens.
- Automated test suite: 17 passing regression and UI tests; the GitHub Actions quality-check workflow runs on important changes.
- Public app displays standings and recent Sleeper transactions only; no team-value leaderboard, matchups, or traded-pick activity panel.
- **Valuation source remains a fixed V1.0 snapshot.** Sleeper activity does not automatically update player values. League-wide publication and any valuation changes require commissioner approval.

## What's new in V2.2

- Quick draft-pick presets (all three rounds for 2027–2029) directly inside **+ Pick**.
- League original-owner dropdown with optional **Other / renamed team** entry.
- Switch between unknown-round picks and specific 1.01–3.12 selections.
- Live value preview, class-strength slider, last-used year and original team remembered locally.
- More readable draft-pick labels, with unchanged pick values and duplicate checks.

## What's new in V2.1

- Type a player's name directly into either team's **Quick Add Player** box, then tap a result or press Enter.
- **Swap sides** with one button, **Undo** the last edit, and keep a local unfinished trade draft on the same device (no external account or data upload).
- All existing valuation settings remain unchanged.

## Live Sleeper league activity (V2.4)

- Verified Sleeper NBA league ID: `1343420484825411584` (Mamba Mentality, 2026, 12 teams).
- The **League Activity** tab uses Sleeper's free read-only API (no API token) to display wins/losses standings and the latest completed transactions. Weekly matchups and traded picks have been removed from the League Activity view.
- The tab fetches data when opened, optionally on demand with Refresh, and checks again about every five minutes while the tab is visible. These are refreshes, not push alerts.
- Player names are fetched from Sleeper's NBA directory when the transaction tab loads and cached locally for a short period; transactions fall back to Sleeper player IDs if names are unavailable.
- No team dynasty valuation totals or fantasy owner fields are reintroduced into the valuation database; this section displays only publicly reported league activity. It does not influence player values or approve trades.
- The live feed needs internet; previously cached Mamba Metrics calculator data remains usable offline.

## Included

- All **303** actual commissioner-ranked players, plus one clearly marked provisional addition (Jusuf Nurkić) from `Mamba_Mentality_League_V1_0.xlsx`.
- Player search, rankings, position filtering, NBA teams, and FPPG. Fantasy team ownership and combined team values are intentionally excluded.
- Trade package builder with up to eight assets on each side.
- Draft pick values (2027–2031), three rounds, unknown selections valued at the round average, 10% annual discount, and user-set class multiplier 0.8–1.2.
- Highest-player-only elite premium: 3% at 6,000; 5% at 7,000; 8% at 8,000; 10% at 9,000.
- Roster-space adjustment: 500 points per net extra incoming player beyond free slots.
- Cross-trade asset duplication prevention; requires an original team for every draft pick and prevents two picks with the same year/round/original team.
- Fairness bands based on the difference divided by the larger adjusted side total.
- Copy/share trade report; PWA manifest; offline support via service worker.

## Publish with GitHub Pages

1. Open [Settings → Pages](https://github.com/HeWhoRemainsOn1/mamba-metrics/settings/pages).
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select **main** and **/(root)**, then **Save**.
4. Check the Pages deployment and open `https://hewhoremainson1.github.io/mamba-metrics/`.

GitHub Pages availability and deployment must be confirmed before sharing the URL. For iPhone, open the deployed URL in Safari and choose **Share → Add to Home Screen**. For Android, use Chrome's **Install app/Add to Home screen** option when available.

## Updating values

Edit/replace `data.js` with a **commissioner-approved** new snapshot. It must define `window.MAMBA_DATA` as an object matching the current structure; keep a version, an accurate `snapshotDate`, all players with unique names, and the draft/settings parameters. After publishing, the PWA checks the network for newer files and retains previously cached data for offline use. The existing Monday ChatGPT research automation does **not** automatically publish or approve changes to GitHub.

## Important

This is an **advisory-only** calculator, not an automatic trade-veto system. Historical production, injuries/health, role evidence, and ownership data are not all complete or live; valuations are provisional. Draft pick ownership requires external commissioner verification. No Sleeper integration, NBA API, analytics, advertising, or account credentials are used.

## Testing

Before official league release, verify trade results against the spreadsheet, test unknown vs known picks, duplicate assets, premium brackets, roster space adjustments, offline launch, and both iOS/Android install flows. The PWA currently uses an SVG icon; PNG icons and device-specific polish are possible next enhancements.


### Lock-In matchup scores

Mamba Mentality uses Sleeper NBA Lock-In mode (`game_mode: 1`). We checked the current week matchup response: `points` equals the sum of `starters_points`, but these API values do not reliably represent the official game selections and lock-in totals. V2.4.2 deliberately hides numerical scores for this league rather than suggesting that public API totals are authoritative. Matchup pairs remain visible, with a link to view official scores in Sleeper. This is an accuracy safeguard, not a broken refresh. Do not re-enable public endpoint scores unless they have been verified against Sleeper's displayed Lock-In totals.


### V2.4.4 connection resilience

- Retry transient Sleeper connectivity and rate-limit errors.
- Load recent transactions even if owner/team metadata cannot be retrieved.
- Show partial failures and counts instead of hiding the entire feed.
- Cache the last successful league activity locally for 24 hours to avoid a blank screen during temporary connection trouble.

## December 28, 2026 — prospect valuation pathway

Thomas Sorber (OKC, C, age 21, 2025 pick 15) is searchable and selectable with a separately labeled **1,800 prospect estimate**, not a production-model value or a new official baseline rank. No NBA regular-season FPPG is reported. Reference: Joan Beringer (2,495) and Khaman Maluach (2,297), comparable young first-round centers. Average 2,396 × 75% = 1,797, rounded to the nearest 100. The 25% combined discount is a discretionary estimate: 15 percentage points for injury uncertainty and 10 for unproven role/production. Review after NBA debut and again after 10 played games. The official NBA roster/player page and Dec 27 injury report are recorded in the player's data. All prior 305 player records and trade rules are unchanged. Prospect entries store `valuationType: "prospect"`, `rank: null`, and `fppg: null` until NBA production can be verified. Do not treat absent games as zero production.

## December 28, 2026 — Kawhi Leonard

Added to the ranked player database with the recovered Release Candidate QA Age multiplier test formula (same inputs and method used for Duren/Nurkić). StatMuse shows two played regular-season games, totaling 59.5 fantasy points under league scoring (29.75 FPPG). 2/10 sample shrinkage, PF replacement 14.000420480549199, original maximum adjusted VAR 32.914109879, production scale 5500, age multiplier 0.85, analyst upside 10/100, neutral health/role 500 apiece, scarcity 354.2. Total **1,902**, rank 222; source and inputs stored in data.js. Dec 28 NBA injury report: OUT, left knee surgery, return unknown, review flagged. The injury is not a new manual penalty to the frozen V1.0 model. Existing player values remain unchanged; lower ranks shift by one. Sources: https://www.statmuse.com/nba/player/kawhi-leonard-2177/game-log and https://ak-static.cms.nba.com/referee/injury/Injury-Report_2026-12-28_05_00PM.pdf.
