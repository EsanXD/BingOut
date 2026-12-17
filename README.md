# BingOut

**Cross-library head-to-head Lockout Bingo for Steam, Epic Games, and Non-Steam libraries.**

Connect your public Steam profile (no Steam password required), import your Epic Games, and add Non-Steam titles (which friends can confirm with 1 click in the lobby). Vote on shared games, spin the animated CS:GO-style case reel, veto unwanted challenges, and race across a 1-hour blitz, 2–3 hour session, or week-long pop-in/pop-out showdown.

## Features

- **Trust-First Auth:** Sign in with Email/Password (`scrypt` salted hashing) or Google / Firebase Auth—never enter your Steam password.
- **Public Steam Scraper + Cross-Store Matching:** Paste any public Steam profile URL, vanity handle, or SteamID64 to fetch your games (with clear private-profile warnings), import Epic Games via Playnite/Heroic/GDPR JSON or quick-pick, and add Non-Steam titles with rival manual confirmation in lobbies.
- **Flexible Game Modes & Mutual Ready Gates:**
  - **Single-Game Focus:** Mutual agreement auto-picks the game; split picks trigger a **CS:GO Case Opening** RNG spin with a **1-in-4 razor-edge near-miss** mechanic.
  - **Mini-Playlist (Up to 5 Games):** Agreed picks auto-lock; an animated **5-Slot Draft Carousel** fills the remaining slots.
  - **Full Library Chaos:** Pulls across your entire shared library overlap.
  - **`ANY GAME` Wildcard Category:** Configurable ratio (`0%`, `25%`, `50%`, `100%`) of squares completable in any game of your choice—with strict server-side enforcement preventing reusing the same game twice.
- **Concise Scannable Objectives + AI-First Generator:** Crisp ~5-word challenges readable directly on the board, powered by Gemini structured JSON (cached in DB) with a curated & procedural fallback bank.
- **Screenshot Proof or Honor System:** Choose strict **Screenshot Proof** (`Ctrl+V` instant paste, WebP compression, PNG/WebP/JPG magic-byte checks, 2 MB limit, auto-cleaned 1 hour after match completion and 7 days max) or **Honor System** 1-click claiming, with rival disputes and accidental unclaim undo.
- **Animated Post-Match Highlight Reel:** Timestamp-by-timestamp replay reconstructing the board with attached screenshots and trigger-based funny commentary (speedrun openers, clapbacks, streaks, friendly fire, nail-biters).

## Quick Start

```bash
npm install
cp .env.example .env.local # optional — works out of the box locally with zero keys!
npm run dev
```

Open `http://localhost:3000` and try **Demo P1: Alex** / **Demo P2: Sam** or register with Email & Password.

## Environment Variables (Optional Integrations)

See [.env.example](./.env.example) to connect:
- `GEMINI_API_KEY` — AI-first bespoke challenge generation
- `STEAM_WEB_API_KEY` — Official Steam Web API (public Steam XML/HTML scraping works without a key)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` or `NEXT_PUBLIC_FIREBASE_*` — Google Sign-In
- `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` — IGDB metadata enrichment
- `DATABASE_URL` & `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` — PostgreSQL (Drizzle ORM) + Supabase Storage

## Scripts

```bash
npm run dev        # Start local dev server
npm run build      # Production build
npm run typecheck  # TypeScript strict check
npx vitest run     # Unit test suite
npm run db:push    # Push Drizzle schema to PostgreSQL
```

See [docs/WEBAPP_PLAN.md](./docs/WEBAPP_PLAN.md) for the full architecture and schema blueprint, and [docs/milestones.md](./docs/milestones.md) for the project audit and step-by-step roadmap.
