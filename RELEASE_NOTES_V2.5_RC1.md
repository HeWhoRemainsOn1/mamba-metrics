# Mamba Metrics V2.5 RC1 — Release preparation

**Date:** December 12, 2026  
**Deployment:** https://hewhoremainson1.github.io/mamba-metrics/  
**Audience:** Mamba Mentality dynasty fantasy basketball league (12 teams)  
**Status:** Release candidate for commissioner review. Not an automatic trade-approval system.

## Included

- Trade calculator with player search, multi-asset trades, share/copy, undo, swap and locally saved trade drafts.
- Draft-pick entry for 2027–2031, known/unknown slots, original-team identity, and round-year presets for 2027–2029.
- Trade summaries and explainable value components.
- Read-only Sleeper League Activity: standings and recent completed transactions. League ID: 1343420484825411584.
- Installable mobile PWA with offline cached valuation data.

## Data and limits

- Player valuations are **the unchanged 303-player V1.0 snapshot dated December 12, 2026**, not live NBA values.
- Team dynasty valuation totals and player fantasy-ownership fields are excluded from the currently served app files.
- Sleeper transactions and standings are periodically refreshed while open, not live push alerts.
- The calculator cannot confirm draft-pick ownership or decide whether a trade is legal under league rules.
- Previous versions of public GitHub files may still be accessible in repository history.

## Validation

- Commissioner completed seven phone checks: loading/navigation; trades; draft picks; reopening saved trades; offline calculator; connected Sleeper refresh; and privacy/navigation.
- GitHub Actions runs valuation and DOM interaction regression checks on app changes. 17/17 passed before RC1 labeling.
- The final RC1 commit must also pass CI and GitHub Pages deployment before release.

## Commissioner release checklist

- [x] Seven reported phone tests passed.
- [x] 303 player records preserved; valuation rules unchanged.
- [x] Removed team dynasty-value screen and owner fields from current public data.
- [x] Removed weekly matchups and traded-picks screens from League Activity.
- [ ] RC1 GitHub Actions checks pass.
- [ ] RC1 Pages deployment succeeds.
- [ ] Commissioner approves sharing the app link with the league.

## Proposed announcement

Mamba Mentality: We're preparing Mamba Metrics, our league's new dynasty basketball trade calculator. You can compare player and draft-pick packages, see how the calculator arrives at its assessment, and check Sleeper standings and recent transactions.

Player values use a dated commissioner baseline, not live NBA rankings. Results are advisory only: they don't automatically approve or veto a trade, and pick ownership still needs to be verified. Combined franchise values are intentionally not displayed.

App link (share once approved): https://hewhoremainson1.github.io/mamba-metrics/
