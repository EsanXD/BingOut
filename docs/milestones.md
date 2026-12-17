# BingOut — Project Status, Goals & Step-by-Step Milestones

> **Reference:** Cross-checked against [WEBAPP_PLAN.md](../WEBAPP_PLAN.md) and the live codebase in `src/` (`EsanXD/BingOut`).

---

## 1. Where BingOut Stands Today (Project Audit)

BingOut already has a **complete, playable local MVP** with a distinct **Tactical Arcade Broadcast** UI, 26 API routes, 17 passing unit tests, and 0 TypeScript errors. The biggest gap between today and playing online with friends on separate PCs is **cloud persistence & multi-instance realtime** (swapping the local `.data/db.json` + in-memory SSE layer for Supabase Postgres/Realtime + cloud object storage).

### Milestone Progression

```mermaid
flowchart LR
    M1["M1: Local MVP\n✅ COMPLETE"] --> M2["M2: Live Friends Beta\n🎯 NEXT UP"]
    M2 --> M3["M3: AI Flywheel &\nCustom Boards"]
    M3 --> M4["M4: Community Pool &\nPublic Hardening"]
    M4 --> M5["M5: Profiles, Shareables\n& 2v2 / FFA Modes"]
```

### System-by-System Audit vs. Plan

| System | Status | What Exists Today | What Remains |
| :--- | :--- | :--- | :--- |
| **Auth (Email + Google/Firebase)** | 🟡 Partial | Working `scrypt` Email/Password (`register`/`login`), signed cookies, Google OAuth & Firebase token routes (`src/lib/auth.ts`, `src/lib/google-auth.ts`) | Wire live Google OAuth / Firebase keys (or Supabase Auth); add password reset & email verification for public launch |
| **Steam Library Linking** | ✅ Ready | Public URL / vanity / SteamID64 scraper (`src/lib/steam.ts`) with private-profile warnings & zero Steam login | Add optional `STEAM_WEB_API_KEY` + batched IGDB metadata enrichment for unseen games |
| **Epic & Non-Steam Libraries** | ✅ Ready | Playnite/Heroic/GDPR JSON/CSV importer, Quick-Pick Epic catalog, Non-Steam console + 1-click rival confirmation in lobbies | Require IGDB/Steam lookup when adding to *global* catalog later |
| **Game Voting, RNG & Mutual Ready** | ✅ Ready | Strict mutual Ready/Unready across every stage, unanimous auto-pick, CS:GO Case reel + 5-slot Playlist carousel with 1-in-4 near-misses (`RngSpinnerStage.tsx`) | Optional lobby chat / rematch vote polish |
| **Bingo Engine & `ANY GAME` Tiles** | ✅ Ready | ~5-word scannable tiles, balanced `3×3`/`5×5`/`6×6` grids, hazard-striped Veto phase, `ANY GAME` no-reuse enforcement, accidental Unclaim (`bingo-rules.ts`, `board-generator.ts`) | Custom Board Builder & reusable Board Packs |
| **AI Challenge Generator** | 🟡 Wired | Structured JSON Gemini client + fallback bank (`src/lib/ai-generator.ts`) | Add `GEMINI_API_KEY`, single-shot multi-duration pack, `thinkingBudget: 0`, and Veto/Claim upvote/downvote loop |
| **Proof Uploads & Cleanup** | 🟡 Local Ready | `Ctrl+V` WebP compression, PNG/WebP/JPG magic-byte checks, 2 MB cap, 1-hr post-match + 7-day cleanup (`proof-storage.ts`) | Provision Cloudflare R2 or Supabase Storage bucket + scheduled 1-hr cleanup cron for serverless |
| **Post-Match Replay** | ✅ Ready | Elapsed timestamps + animated `MatchReplayStage.tsx` with 60+ triggered commentary lines (`replay-commentary.ts`) | Shareable PNG highlight card export |
| **Database & Real-Time Sync** | 🟡 Local Only | Full Drizzle Postgres schema written (`src/db/schema.ts`), currently running on `.data/db.json` + in-memory SSE (`store.ts`, `realtime.ts`) | Connect live Supabase Postgres + Supabase Realtime for Vercel/multi-instance hosting |

---

## 2. Step-by-Step Milestones

---

### Milestone 1 — Playable Local MVP (`✅ COMPLETE`)
**Goal:** Prove the full end-to-end BingOut gameplay loop locally on one machine.
- [x] Core pages (`/`, `/library`, `/lobby/new`, `/match/[id]`) + Tactical Arcade Broadcast UI
- [x] Email/Password auth + Demo P1 (`Alex`) / Demo P2 (`Sam`) quick switcher
- [x] Public Steam scraper (no Steam login) + Epic importers + Non-Steam rival confirmation
- [x] Mutual Ready/Unready gates, unanimous auto-pick, CS:GO & Playlist RNG spins (1-in-4 near-miss)
- [x] ~5-word readable tiles, `ANY GAME` no-reuse category, Screenshot Proof vs Honor System, Unclaim undo
- [x] Post-match timestamped animated replay with triggered commentary + 1-hour post-match proof cleanup
- [x] Clean repo published to `https://github.com/EsanXD/BingOut` with 17 passing unit tests

---

### Milestone 2 — Live Friends Beta (`🎯 NEXT PRIORITY`)
**Goal:** Deploy BingOut online so two friends on different computers can connect their real Steam/Epic libraries and play a live match with zero local setup.

#### Step-by-Step Tasks
1. **Provision Cloud Services (Free Tiers):**
   - [ ] Create a **Supabase** project (PostgreSQL database + Realtime).
   - [ ] Create a **Cloudflare R2** bucket (10 GB free, \$0 egress) *or* a Supabase Storage `proofs` bucket.
   - [ ] Grab a **Gemini API Key** (Google AI Studio) for live AI challenge generation.
   - [ ] Grab **Twitch / IGDB** Client ID & Secret for automatic game covers, genres, and summaries.
   - [ ] *(Optional)* Configure **Google OAuth 2.0** or **Firebase Auth** credentials for 1-click Google Sign-In.
2. **Swap Local JSON Store → Live PostgreSQL (Drizzle):**
   - [ ] Add Drizzle DB client (`src/db/index.ts`) and run `npm run db:push` against Supabase Postgres.
   - [ ] Update `src/lib/store.ts` to read/write via Drizzle when `DATABASE_URL` is configured (keeping `.data/db.json` fallback for offline tests).
   - [ ] Seed `canonical_games` from `src/data/catalog.ts` on initial DB migration.
3. **Swap Single-Process SSE → Multi-Instance Realtime:**
   - [ ] Update `src/lib/realtime.ts` and `src/app/match/[id]/page.tsx` to subscribe via **Supabase Realtime** (Broadcast / Postgres Changes) so votes, ready states, vetoes, and square claims sync instantaneously across Vercel serverless instances.
4. **Wire Production Proof Storage & Scheduled 1-Hour Cleanup:**
   - [ ] Connect Cloudflare R2 (S3-compatible PUT/DELETE) or verify Supabase Storage upload + delete in `src/lib/proof-storage.ts`.
   - [ ] Add a protected cron endpoint (`POST /api/cron/cleanup-proofs` with `CRON_SECRET`) triggered every 15 minutes via Vercel Cron (plus a 7-day bucket lifecycle rule as backup).
5. **Deploy & Playtest:**
   - [ ] Deploy `EsanXD/BingOut` to **Vercel**, set all environment variables, and verify HTTPS cookies + Discord webhooks.
   - [ ] Run a real 1-hour Blitz and a Weekly Pop-In/Pop-Out test match with a friend across separate PCs!

#### Milestone 2 Exit Criteria ("Done" Looks Like)
- Two friends on separate devices can register/sign in, paste their real public Steam URLs, play a full `Vote → RNG Spin → Veto → Live Race → Replay` match in real time, and see proof screenshots auto-deleted 1 hour after the match ends.

---

### Milestone 3 — Smart AI Flywheel & Custom Boards
**Goal:** Cut AI cost/latency to pennies per 1,000 games, automatically improve challenge quality from gameplay, and unlock Custom Boards & Private Friend Packs.

#### Step-by-Step Tasks
1. **Optimize AI Challenge Generation (`src/lib/ai-generator.ts`):**
   - [ ] Generate **15 challenges covering all 3 durations (`1h`, `2-3h`, `weekly`) in 1 single API call** per unseen game (3× fewer calls).
   - [ ] Set `thinkingConfig: { thinkingBudget: 0 }` on Gemini 2.5 Flash / Flash-Lite for faster, ~3–5× cheaper JSON generation.
   - [ ] Add automatic **IGDB enrichment** during Steam/Epic sync (`src/lib/igdb.ts`) so newly discovered games get accurate genres, modes, and summaries before hitting the LLM.
2. **Implicit Crowd-Quality Loop (Zero Extra UI Needed):**
   - [ ] When players **claim** an AI-generated square, increment `upvotes` on its `game_objectives` record.
   - [ ] When players **veto/ban** an AI-generated square pre-match, increment `downvotes`—auto-retiring low-scoring challenges from future boards.
   - [ ] Add a per-user daily cap on AI generation for unverified custom Non-Steam titles to prevent quota burn.
3. **Private Custom Challenges & Custom Board Builder:**
   - [ ] Add `custom_boards` / `custom_board_squares` tables and private user-scoped `game_objectives` (`visibility: "private"`).
   - [ ] Build a **Custom Board Editor (`/boards/new`)** where players can manually type or mix-and-match `3×3` / `5×5` squares (game-specific or `ANY GAME`), save reusable **Board Packs**, and launch a match directly from any saved pack or share code.

#### Milestone 3 Exit Criteria ("Done" Looks Like)
- Unseen Steam/Epic games generate a cached 15-challenge pack once in ~1–2 seconds; vetoed junk naturally disappears over time; and friends can build, save, and play custom inside-joke boards.

---

### Milestone 4 — Community Challenge Pool & Public Launch Hardening
**Goal:** Safely open BingOut to the wider public with self-moderating user-submitted challenges and strong anti-abuse guardrails.

#### Step-by-Step Tasks
1. **4-Layer Anti-Junk Community Submission Pipeline:**
   - [ ] Add opt-in **"Submit to Global Pool"** checkbox on custom challenges (default stays private).
   - [ ] **Layer 1 (AI Gatekeeper):** Run a cheap `gemini-2.5-flash-lite` check on submit for toxicity/spam, game-mechanic accuracy, duplicate detection, and ~5-word clarity polish.
   - [ ] **Layer 2 (Trial / Probation Pool):** Approved submissions enter `status: "trial"` (max 1–2 trial tiles per match, tagged `COMMUNITY`); auto-promote to `approved` after `>= 3` claims with `< 30%` veto rate & `0` reports, or auto-retire after `>= 3` vetoes with `0` claims or `>= 2` reports.
   - [ ] **Layer 3 (Verified Global Catalog):** Restrict global game additions to verified Steam AppID / IGDB matches (free-text Non-Steam games remain user-scoped).
   - [ ] **Layer 4 (Trust & Moderation):** Require `>= 1` completed match before global submission, cap at 3–5 submissions/day, track author trust scores, and build a minimal `/admin/review` queue for reported squares.
2. **Security, Auth & Abuse Protection:**
   - [ ] Add IP/user rate limiting (Upstash Redis or middleware) on auth, Steam scraping, AI generation, and proof uploads.
   - [ ] Wire Forgot Password & Email Verification (Resend or Supabase/Firebase Auth).
   - [ ] Add basic error monitoring (Sentry free tier) and uptime checks.

#### Milestone 4 Exit Criteria ("Done" Looks Like)
- Strangers can sign up, submit custom challenges without junk flooding the pool, and the app handles traffic spikes safely with capped AI/storage spend.

---

### Milestone 5 — Profiles, Shareables & Expanded Modes
**Goal:** Maximize long-term replayability, friend bragging rights, and viral sharing.

#### Step-by-Step Tasks
1. **Player Profiles & Stats (`/profile`):**
   - [ ] Lifetime win/loss record, fastest Bingo time, total squares locked, favorite games, and browsable past match replays.
2. **Shareable Post-Match Highlight Card:**
   - [ ] One-click PNG export of the completed mini-board, final score, winner badge, and best replay commentary line for dropping straight into Discord.
3. **Expanded Multiplayer Formats & Polish:**
   - [ ] **2v2 Teams** and **3–4 Player Free-For-All Lockout** boards.
   - [ ] Optional subtle in-match SFX (tile claim, rival steal alert, "1 away from Bingo" warning, victory fanfare).
   - [ ] *(Stretch)* Optional toggleable **AI Vision Referee** that gives a fun non-blocking confidence check on uploaded screenshots.

---

## 3. Recommended Execution Order

| Priority | Milestone | Why Now |
| :---: | :--- | :--- |
| **1st** | **M2 — Live Friends Beta** | Unlocks real 2-player playtesting across separate PCs right away—real games will reveal the best UX tweaks immediately. |
| **2nd** | **M3 — AI Flywheel & Custom Boards** | Makes every unseen game awesome at pennies per 1,000 games and unlocks custom friend boards. |
| **3rd** | **M4 — Community Pool & Hardening** | Required before sharing publicly on Reddit/Discord so junk and bots can't pollute the DB or burn quota. |
| **4th** | **M5 — Profiles & Expanded Modes** | High-fun retention & growth features once the core 1v1 loop is battle-tested. |
