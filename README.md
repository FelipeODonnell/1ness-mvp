# 1ness-mvp

Full-stack implementation of the **1ness** bilateral OTC derivatives post-trade platform covering **Equity Swaps** (flagship full lifecycle), **Vanilla Equity Options**, **Interest Rate Swaps**, and **Interest Rate Swaptions**.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + Vite in an institutional Classic 3-column layout, with a session access gate, a right-hand 8-step **Guided Tour & Next Steps** panel, a dedicated **Lifecycle Day Control**, and full ISDA/Term Sheet inspection modals.
- **Backend (`server/`)**: Node.js `node:http` REST API (`PORT`, `HOST`, `DB_PATH`, `ACCESS_CODE`) + persistent SQLite (`node:sqlite`) + SHA-256 hash-chained shared ledger (`node:crypto`).
- **Quantitative & Policy Engine (`shared/`)**: Pure mathematical engine for Actual/360 financing, piecewise resets, dividends, stock splits, portfolio CSA margining (`$0 Threshold / $250,000 MTA / $10,000 Rounding`), Split Disputes, Initial Margin (`$40M Alert / $50M Cap`), collateral haircuts, Wrong-Way Risk enforcement, Option/Swaption activation gates, IRS Atomic Clearing Novation, and Portfolio Compression.

## Commands

```bash
# Development (hot-reload API on :3101 + Vite UI on :3100)
npm run dev

# Run quantitative math and API integration test suite
npm test

# Production build & single-port start
npm run build
npm start
```

## Docker / Live Server Environment Variables

Build and run using the included `Dockerfile`:

- `PORT` (default `3100`)
- `HOST` (default `0.0.0.0`)
- `DB_PATH` (default `data/1ness.db`; mount a persistent volume at `/data` and set `DB_PATH=/data/1ness.db`)
- `ACCESS_CODE` (required session access code)

## Key Demonstrated Workflows

1. **5-View Role & Privacy Isolation**: Switch between **Admin**, **Apex Trading**, **Apex Middle Office**, **Meridian Trading**, and **Meridian Middle Office** — internal credit limits and credit holds never leak to the counterparty.
2. **Pre-Trade Credit Gate & ISDA Short-Form vs. Long-Form**: Real-time `Pass / Review Required / Blocked` checks plus automatic detection of LIVE ISDA vs. Long-Form (`Vanguard Institutional`).
3. **Front Office Pending Actions & Day Simulator**: Amend or cancel trades prior to affirmation and step cleanly across any valuation day (`Day 0 – Day 365`) via **Lifecycle Day Control**.
4. **Interactive Day 0 → Day 90 NVDA Worked Example**: Step through Affirmation (`Day 0`), IM Check (`Day 1`), Portfolio VM (`Day 12: $1,260,000`), Dividend (`Day 30: +$17,000`), 2:1 Split (`Day 45`), Partial Close (`Day 60: +$350,000`), and Quarterly Reset + Simultaneous Margin Release (`Day 90: +$1,343,489.58`).
5. **Layer 1 vs. Layer 2 Separation**: Per-trade cashflows operate separately from Whole-Book CSA Margining, Split Disputes, Haircuts (`0%` USD / `8%` Foreign / `1%–4%` UST), and Wrong-Way Risk blocking.
