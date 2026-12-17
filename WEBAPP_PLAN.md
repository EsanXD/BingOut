# BingOut — Cross-Library Lockout Bingo Webapp Plan

> **Working Concept:** A head-to-head competitive gaming webapp where two players connect their Steam and Epic Games libraries, discover the games they both own, and race across a dynamically generated **Lockout (Knockout) Bingo** board tailored to a 1-hour blitz, 2–3 hour session, or week-long pop-in/pop-out showdown.

---

## 1. Product Vision & Core Loop

Friends often own dozens—or hundreds—of overlapping games across Steam and Epic Games, yet struggle to pick what to play together. This webapp turns a shared backlog into a structured, fast-paced race inspired by **Lockout Bingo** (popularized in speedrunning and challenge communities).

### Locked-In Design Pillars
- **Trust-First Auth (No Steam Login!):** Users sign in with **Email/Password** or **Google** (Firebase Auth / Supabase Auth / Google OAuth)—they **never** enter their Steam password. Linking Steam just takes a public profile URL, vanity handle, or SteamID64, with a clear warning if the profile or Game Details are private.
- **Target Scope:** Built for a **friends-first** launch, architected cleanly on **Next.js + TypeScript + Supabase** so it can scale publicly later.
- **Epic Games Strategy:** **Playnite / Heroic / Epic GDPR JSON importers** and a fast **searchable Epic catalog picker** (with optional Epic OAuth badge).
- **Flexible Game Spread:** Configurable per match—**Single-Game Focus (1 game)**, **Mini-Playlist (3–5 games)**, or **Full Library Chaos (1 unique game per square)**.
- **AI-First Challenges + Mandatory Proof:** An LLM generates bespoke, funny, game-specific objectives tailored to each matched game. Any **non-deterministic** square **requires a screenshot upload** to claim; **deterministic** squares (Steam Achievements) auto-verify via API without requiring a screenshot.

### Core Gameplay Loop
1. **Connect Libraries:** Both players link Steam and/or Epic Games to build their personal game catalog.
2. **Find Overlap & Pick Pool:** The app computes the **shared game intersection** (including cross-store matches, e.g., Player A owns *Rocket League* on Steam and Player B owns it on Epic). Players filter to games they have installed or are willing to play.
3. **Configure Match:** Pick a duration tier (**1 hr**, **2–3 hrs**, or **Weekly Pop-In/Pop-Out**), ruleset (**Lockout**, **Blackout**, or **Classic Bingo**), and game spread (`1 game`, `3–5 games`, or `1 game per square`).
4. **Generate & Veto:** The **AI-first generator** crafts a balanced bingo grid (blended optionally with auto-verifiable Steam achievements) where **every square belongs to a single shared game**. Both players review the board and spend **vetoes** to swap out unwanted squares.
5. **Race, Prove & Claim:** Players race to complete objectives, paste/upload required screenshot proof for AI squares (or trigger auto-verification on Steam achievement squares), and lock their opponent out until someone wins or time expires.

---

## 2. Game Modes, Durations & Rulesets

### 2.1 Duration Presets

| Preset | Target Length | Default Grid | Pacing & Objective Scope | Sync Style |
| :--- | :--- | :--- | :--- | :--- |
| **Quick Blitz** | **1 hour** | `3x3` (9 squares) | Fast, high-chaos micro-objectives (open a chest, 1v1 round win, kill an enemy with a starter weapon, reach first checkpoint). Strongly prioritizes **already-installed** or small-download games. | Live synchronous |
| **Session Showdown** | **2–3 hours** | `5x5` (25 squares) | Mix of quick hits, mid-length milestones (beat first boss, craft gear, win a best-of-3 PvP set, earn common Steam achievements), and short indie completions. | Live synchronous |
| **Weekly Pop-In / Pop-Out** | **3–7 days** | `5x5` or `6x6` | Async-friendly progression goals, rare achievements, full completions of short games (2–6 hr HLTB), multi-stage grinds, plus optional scheduled PvP "duel squares." | Asynchronous with activity feed & notifications |

### 2.2 Bingo Rulesets
- **Knockout / Lockout Bingo (Default):** Once Player A claims a square, it is **locked**—Player B can no longer claim it. Win by completing a **Bingo line** (row, column, or diagonal) *or* claiming a **majority of squares** (e.g., 5/9 on 3x3, 13/25 on 5x5) if all lines become blocked.
- **Score Attack / Blackout (Great for Weekly):** Squares remain locked on claim, and the match runs until the timer expires or all squares are claimed. Highest total points/squares wins (harder squares can optionally be worth 2–3 pts).
- **Classic Race (Non-Lockout):** Both players can claim any square; first player to complete a line (or 2 lines) wins.

### 2.3 Game Voting, RNG Spin Animations & Mutual Ready Gates
Every stage of board creation (**1. Vote Games → 2. RNG Spin → 3. Board Veto → 4. Live Race**) uses a strict **mutual Ready / Unready gate**—both players can toggle Ready or Unready freely, and neither player can unilaterally force the next stage until both are ready.

- **Single-Game Focus (Unanimous Auto-Pick or CS:GO Case Opening Spin):**
  - Each player selects **1 shared game** they want to play and clicks Ready.
  - **Mutual Agreement:** If both players pick the **same game**, it is **automatically chosen** and skips straight to board generation!
  - **Different Picks:** Once both players are ready, the server runs a 50/50 RNG draw and plays a synchronized **CS:GO-style Case Opening reel** with game cover art, synthesized deceleration ticks, and a **1-in-4 razor-edge near-hit/miss** where the gold selector needle stops pixels from the seam next to the runner-up game.
- **Mini-Playlist (Up to 5 Games — Auto-Lock Agreed + RNG Draft Carousel):**
  - Each player votes for **5 shared games**. Any game **both players agree on** is **automatically locked in** with zero RNG.
  - Once both players are ready, an animated **RNG Draft Carousel** spins sequentially only for the remaining contested slots (also featuring 1-in-4 near-miss suspense) to complete the lineup.
- **Non-Steam Games & Rival Confirmation:** Players can add any non-Steam title (Game Pass, Switch, PlayStation, Riot, Minecraft, etc.) to their profile. In the match lobby, the other player gets a 1-click **"I Own This Too"** button to manually confirm ownership and unlock it in the shared pool.
- **No Installed-Only Filtering:** Every game in a player's library is considered fair game unless vetoed.
- **"Any Game" Category (No Game Attached):** Configurable ratio (`0%`, `25%`, `50%`, `100%`) of wildcard squares not bound to any specific title. Players can complete each in any game of their choice, **but cannot reuse the same game twice** (enforced client- and server-side).
- **Scannable ~5-Word Objectives:** Every challenge title is a plain, literal 3–6 word command readable straight off the tile without needing to click in.

---

## 3. Account Linking & Library Access (Platform Realities)

Integrating Steam and Epic Games requires accounting for a major real-world API difference between the two platforms.

### 3.1 Steam Integration (Public Profile Link & Scraper — Zero Steam Login!)
To maximize player trust (gamers are understandably cautious about Steam login popups due to phishing scams), **users never sign in with Steam**:
- **Public Profile Input:** Users simply paste their Steam profile URL (`steamcommunity.com/id/yourname` or `steamcommunity.com/profiles/76561198...`), vanity handle, or 17-digit SteamID64.
- **Profile Privacy Detection & Game Scraping:**
  1. Resolves the public Steam XML profile (`?xml=1`) to extract `steamID64`, display name, avatar, and `<privacyState>`.
  2. If `<privacyState>` is not `public`, immediately returns a prominent **Private Profile Warning** linking straight to `https://steamcommunity.com/my/edit/settings` with 3-step instructions.
  3. Fetches all owned games via `IPlayerService/GetOwnedGames/v1` (when `STEAM_WEB_API_KEY` is configured) **or** automatically falls back to scraping Steam's public games XML (`/games/?tab=all&xml=1`) and public HTML `rgGames` payload (works with zero Steam API key!).
  4. If Game Details are hidden (empty game list), surfaces the same **Private Game Details Warning** so the user knows to toggle *Game details → Public* (and can switch back after syncing).
- **Achievements & Playtime:** `ISteamUserStats/GetSchemaForGame/v2` and `GetPlayerAchievements/v1` power auto-verification on deterministic Steam Achievement squares.
- **Non-Game Filtering:** Filters out Steam soundtracks, tools, dedicated servers, and non-game software.

### 3.1b Website Authentication Options (Email/Password + Google)
| Option | Best For | Pros | Tradeoffs |
| :--- | :--- | :--- | :--- |
| **Supabase Auth** *(Top Pick if using Supabase DB)* | Single-vendor simplicity | Email/Password + Google OAuth built directly into the same Supabase project as Postgres, Realtime & Storage (50k MAU free). | Tied to Supabase if you ever move off it. |
| **Firebase Auth** *(Great choice!)* | Familiar, rock-solid Google/Email auth | Super fast Email/Password + Google Sign-In setup, generous free tier; already supported via `POST /api/auth/firebase` ID token verification. | Separate dashboard from Postgres/Supabase. |
| **Built-In `scrypt` + Direct Google OAuth** *(Active right now!)* | Zero external lock-in & instant local dev | Works out of the box locally with salted `scrypt` password hashing + HTTP-only cookies + direct Google OAuth 2.0 (`/api/auth/google`). | You manage password-reset emails yourself later (e.g., via Resend). |
| **Clerk** | Fastest drop-in hosted UI | Gorgeous pre-built login/profile components, 10k MAU free. | Pricing jumps sooner at scale. |

### 3.2 Epic Games Integration (API Constraint & Compliant Solution)
> **Important Technical Constraint:** Epic Account Services (EAS) provides OAuth 2.0 for **login, basic account identity, and friends**, **but Epic Games does NOT offer a public third-party Web API to read a user's owned game library.** (EOS Ecom APIs only let a game publisher check entitlements for *their own* published product.) Undocumented reverse-engineered launcher scraping violates Epic's ToS and breaks frequently.

To deliver a smooth, ToS-compliant Epic Games experience in a webapp, implement a **3-tier Epic connector**:
1. **Epic Account OAuth 2.0 Login (Identity):** Users still click *"Connect Epic Games"* to authenticate and link their Epic display name and account ID.
2. **One-Click Library Importers (Fast & Accurate):**
   - **Epic Official Data Export / Launcher Exports:** Drag-and-drop JSON/CSV import supporting **Playnite**, **Heroic Games Launcher / Legendary**, **GOG Galaxy**, or Epic's official GDPR account data export.
   - **Quick-Pick Epic Checklist:** A fast searchable picker pre-loaded with top Epic Store titles and a **"Claimed Epic Weekly Freebies"** quick-add drawer so users can add their relevant multiplayer/indie Epic games in under 60 seconds.
3. **(Phase 3 / Optional) Lightweight Local Sync Helper:** An optional open-source desktop utility that reads local Steam (`libraryfolders.vdf` / `appmanifest_*.acf`) and Epic (`LauncherInstalled.dat` / `Manifests/*.item`) files—simultaneously syncing Epic games **and** auto-tagging which games are currently **installed** on each player's PC.

### 3.3 Cross-Store Game Matching (Canonical Catalog)
If Player A owns *Borderlands 3* on Steam and Player B owns it on Epic, they should still be able to match on it!
- Maintain a `canonical_games` table keyed by **IGDB Game ID** (using the free Twitch/IGDB API).
- Map every Steam `appid` and Epic catalog item to a `canonical_game_id` (via IGDB `external_games` mappings + fuzzy title normalization fallback).
- Enrich each canonical game with:
  - **Genres & Themes** (FPS, Roguelike, Survival, Platformer, RPG, Strategy, Puzzle, Racing, Fighting, Horror)
  - **Game Modes** (Single-player, Co-op, Split-screen, Competitive PvP / Battler)
  - **Estimated Playtime Tier** (Short `< 4h`, Medium `4–15h`, Long `15h+`, Endless/Session-based)
  - **Cover Art & Store Launch Deep-Link** (`steam://run/<appid>` so players can launch a game straight from a bingo square!).

---

## 4. Challenge Generation Engine (AI-First + Deterministic Hybrid)

Every square on the board is a pair: **(Single Shared Game) + (Achievable Objective)**, tagged with a difficulty score (`1 = Easy`, `2 = Medium`, `3 = Hard`), an `is_deterministic` flag, and a `proof_hint` describing what the screenshot should show.

### 4.1 AI-First Generation Pipeline

```mermaid
flowchart LR
    SG["Shared Game Pool\n(IGDB Metadata + Tags)"] --> AI["Primary: LLM Objective Generator\n(Structured JSON + Proof Hints)"]
    SG --> ACH["Deterministic Pool:\nUnearned Steam Achievements"]
    AI --> CACHE[("Cached Game Objectives\nin Postgres")]
    CACHE --> BAL["Board Balancer\n(Difficulty, Variety, Duration)"]
    ACH --> BAL
    TPL["Fallback: Genre Templates\n(If LLM unavailable)"] -.-> BAL
    BAL --> VETO["Pre-Match Veto & AI Reroll"]
    VETO --> BOARD["Final Live Bingo Board"]
```

1. **Primary — AI-First Game-Specific Generator (`is_deterministic = false`):**
   - For each game selected in the match's pool, the backend passes a compact context payload to a fast structured-output LLM (e.g., Gemini Flash via structured JSON schema):
     - Game title, IGDB summary, genres, themes, game modes (PvP/Co-op/Single-player), and estimated completion time.
     - Match duration tier (`1h`, `2-3h`, `weekly`) and sync constraint (`live` vs `async`—suppresses head-to-head PvP unless toggled on).
     - Style anchors (encouraging a fun mix of micro-objectives, chaos/friendly-fire, exploration, PvP duels, and progression milestones).
   - **Screenshot-Verifiability Constraint:** Because non-deterministic squares **enforce screenshot proof**, the prompt instructs the model that every generated objective *must* have a clear visual moment and return a concise `proof_hint` (e.g., *"Screenshot the loot screen showing an opened chest"* or *"Screenshot the kill feed showing a friendly-fire elimination"*).
   - **Smart Caching & Cost Efficiency:** Generated objectives are stored in `game_objectives` keyed by `(canonical_game_id, duration_preset, sync_mode)`. Subsequent matches reuse the cached pool instantly at zero LLM cost, while players can click **"Generate Fresh Ideas"** or veto a square to request fresh AI objectives.
   - **Quality Loop:** Players can upvote/downvote squares after a match; poorly rated objectives are automatically pruned from the cached pool.

2. **Secondary — Deterministic Steam Achievements (`is_deterministic = true`):**
   - Optionally blend a configurable ratio (e.g., `20%–40%` or user slider `0%–100%`) of real **Steam Achievements** pulled via `GetSchemaForGame` + `GetGlobalAchievementPercentagesForApp`.
   - Map global unlock rate to duration tier:
     - **1 hr Blitz:** Unlock rate `>= 35%` (early-game / quick achievements).
     - **2–3 hr Session:** Unlock rate `12% – 45%`.
     - **Weekly:** Unlock rate `3% – 30%`.
   - Filter out achievements already unlocked by either player (`GetPlayerAchievements`). Because these are verified via Steam API, they **do not require a screenshot**.

3. **Safety Net — Genre/Tag Procedural Fallback (`is_deterministic = false`):**
   - If the LLM API is rate-limited or offline, the engine seamlessly falls back to a curated bank of genre-tagged templates so matches never fail to generate.

#### Structured JSON Output Contract (LLM)
```json
{
  "game_title": "Helldivers 2",
  "objectives": [
    {
      "title": "Accidental Democracy",
      "description": "Eliminate an ally (or your rival) with a stratagem or friendly fire.",
      "category": "chaos",
      "difficulty": 1,
      "proof_hint": "Screenshot the death feed or post-mission 'Accidentals' stat >= 1.",
      "requires_pvp": false,
      "is_async_safe": true
    }
  ]
}
```

### 4.2 Starter Objective Idea Bank (Categorized by Gameplay Style)

Below is a blueprint of reusable procedural templates to seed the database, tagged by duration (**1h** = Blitz, **2-3h** = Session, **Wk** = Weekly):

#### Exploration & Loot
- Open a treasure chest, supply crate, or locked container *(1h, 2-3h)*
- Discover a hidden area, secret room, or collectible *(1h, 2-3h)*
- Visit 3 distinct biomes, zones, or map regions *(2-3h, Wk)*
- Buy any item or upgrade from an in-game merchant/shop *(1h, 2-3h)*
- Craft a weapon, tool, or piece of armor from scratch *(1h, 2-3h)*
- Reach the highest accessible point in a level or map *(1h)*
- Fill every slot in your inventory or loadout *(2-3h)*
- Collect `1,000` (or equivalent tier) of the game's primary currency *(2-3h, Wk)*

#### Combat & Action
- Defeat an enemy using only melee / starter gear *(1h, 2-3h)*
- Eliminate an enemy with a headshot, critical hit, or stealth takedown *(1h)*
- Eliminate an enemy using explosives, a trap, or environmental hazard *(1h, 2-3h)*
- Defeat a mini-boss or the first major boss *(2-3h, Wk)*
- Survive a combat encounter with less than 15% HP remaining *(1h, 2-3h)*
- Clear a level, wave, or encounter without taking any damage *(2-3h, Wk)*
- Defeat 25 enemies in a single session/run *(1h, 2-3h)*
- Win a fight while under a self-imposed handicap (no healing or no sprint) *(2-3h)*

#### Chaos, Sabotage & Wildcards (Fun / Party Vibes)
- **Kill an ally / trigger friendly fire** (in games with friendly fire or NPC companions) *(1h, 2-3h)*
- Die to fall damage, drowning, or your own explosive *(1h)*
- Trigger a Game Over screen in under 2 minutes of starting *(1h)*
- Pet an animal, emote at an enemy, or interact with a non-essential NPC *(1h)*
- Smash or destroy 15 breakable objects (crates, pots, barrels, glass) *(1h)*
- Customize your character's outfit, skin, or vehicle paint *(1h)*
- Get killed by the weakest enemy type in the game *(1h)*
- Ragdoll or launch a character/vehicle into the air *(1h)*

#### Head-to-Head / Multiplayer Battler (Requires PvP or Competitive Tag)
- Beat the other player in a direct 1v1 match *(1h, 2-3h)*
- Score First Blood / First Goal / First Lap Lead against your rival *(1h)*
- Win a Best-of-3 set against your rival *(2-3h)*
- Beat your rival using a randomly selected character, faction, or loadout *(1h, 2-3h)*
- Outscore your rival on the end-of-match leaderboard in a public/bot lobby *(1h, 2-3h)*
- Win a match without using your primary ability / ultimate / boost *(2-3h)*
- Come back to win a round after trailing at halftime/mid-match *(2-3h, Wk)*

#### Co-Op Competitive / Side-by-Side Race
- Revive a downed teammate (or your rival) before they bleed out *(1h, 2-3h)*
- Deal the highest total damage in a shared co-op mission *(1h, 2-3h)*
- Reach the extraction zone or finish line ahead of your rival *(1h, 2-3h)*
- Complete a co-op mission on Hard/Heroic difficulty *(2-3h, Wk)*

#### Progression & Completion
- Complete the tutorial or Stage 1 / Act 1 *(1h, 2-3h)*
- Achieve an A-rank, S-rank, or 3-star rating on any level *(2-3h, Wk)*
- Unlock a new character, class, weapon, or skill tree node *(1h, 2-3h)*
- Complete a full run in a Roguelike/Arcade game *(2-3h, Wk)*
- **Complete the entire game** (only eligible for short games `< 3h` in Session mode, or `< 8h` in Weekly mode) *(2-3h, Wk)*
- Unlock any 3 Steam achievements in this game during the match window *(2-3h, Wk)*

### 4.3 Board Balancing & Fairness Rules
- **Line Difficulty Balancing:** Assign each square a difficulty weight (`1`, `2`, or `3`). Place weights using a balanced Latin-square / magic-sum pattern so every row, column, and diagonal has roughly equal total difficulty (no "free bingo row").
- **Async Guardrail:** In **Weekly Pop-In/Pop-Out** mode, synchronous head-to-head PvP squares are disabled by default (unless players toggle *"Include Scheduled Duels"*) so players can progress independently on their own schedules.
- **No Duplicate Game Clumping:** When playing multi-game boards, avoid putting the same game twice in the same row/column/diagonal so players have to diversify to finish a line.
- **Pre-Match Veto Phase:** Once the board generates, both players get **2–3 Vetoes** (configurable). Vetoing a square immediately swaps it for a fresh objective of matching difficulty—either from the same game or a different shared game—solving edge cases like "that game doesn't have chests" or "I don't have a fresh save."

---

## 5. Verification: Screenshot Proof vs. Honor System

Because players may have already unlocked Steam achievements in games they own (making Steam API polling unable to verify re-completions), **all challenges are verified uniformly using the match's chosen Verification Mode**:

| Match Verification Mode | How Squares Are Claimed | Screenshot Required? |
| :--- | :--- | :--- |
| **Screenshot Proof (Default)** | Player pastes (`Ctrl+V`) or uploads a screenshot matching the square's `proof_hint` | **Yes — Enforced by UI & Server API** |
| **Honor System** | 1-click instant claim based on friend trust | **No** (screenshots remain optional for sharing funny moments) |

### 5.1 Frictionless Screenshot Proof UX
Requiring a screenshot must feel effortless during a heated 1-hour race, never like filling out a form:
- **Instant Clipboard Paste (`Ctrl+V`):** Clicking a square opens a lightweight claim modal focused for immediate `Ctrl+V` paste (works straight from `Win+Shift+S`, macOS screenshot, or Steam `F12` copy), alongside drag-and-drop and file picker.
- **Client-Side WebP Compression:** Browser automatically downscales/compresses screenshots to WebP (`max 1280px` wide, `~100–250 KB`) before uploading to Supabase Storage—making claims near-instant and keeping storage costs tiny.
- **Server-Side Enforcement:** When `match.proofMode === "screenshot"`, `POST /api/matches/:id/squares/:squareId/claim` rejects any claim missing a verified `proof_url`.
- **Proof Hint Display:** Every claim modal displays the AI-generated `proof_hint` right above the dropzone so both players agree on what counts.

### 5.2 Live Feed, Disputes & Weekly Pop-In/Pop-Out
- **Instant Lock + Friendly Dispute:** Claiming immediately locks the square (preventing griefing/stalling), posts the event & screenshot thumbnail live in the **Activity Feed**, and gives the rival a **Dispute / Review** button if something looks questionable (marks square `disputed` until approved/resolved). Players also have an **Unclaim** button for accidental submissions.
- **Discord Webhook Integration (Great for Weekly Mode):** Paste a Discord channel webhook URL to automatically post every square claim **along with any attached screenshot proof** and Bingo threat alerts (*"Alex is 1 square away from a Bingo!"*).
- **Optional Future Upgrade (Phase 3):** Toggleable **AI Vision Referee** that previews the uploaded screenshot against the `proof_hint` to give a fun confidence callout without blocking human override.

---

## 6. User Flows & Interface Blueprint

### 6.1 Key Pages / Views
1. **Landing & Auth (`/`)** — Pitch, quick interactive demo board preview, "Sign in with Steam" / "Sign in with Epic" / "Sign in with Discord".
2. **My Library (`/library`)** — Connected accounts status, Steam sync button + privacy helper, Epic importer / quick-pick modal, "Installed / Ready" favorites toggle, searchable game grid.
3. **Create / Join Match (`/lobby/new`, `/lobby/:code`)**:
   - Shareable 6-character invite code / URL.
   - Live **Shared Games Panel** showing the exact overlap count (e.g., *"42 Shared Games — 28 Steam, 9 Epic, 5 Cross-Store"*).
   - Quick checkboxes to narrow the **Ready Pool** (installed games, tags, or specific picks).
   - Match settings: Duration (`1h`, `2-3h`, `Weekly`), Grid (`3x3`, `5x5`), Mode (`Lockout`, `Blackout`, `Classic`), Game Spread (`Single`, `3–5 Playlist`, `Full Chaos`), Vetoes, and Deterministic Achievement Mix %.
4. **Veto Lobby (`/match/:id/veto`)** — Reveals the generated board with timer paused; players click squares to reroll until both click **Ready**.
5. **Live Match Board (`/match/:id`)** — The main screen:

```text
+-----------------------------------------------------------------------------+
| [LOGO]  SESSION SHOWDOWN (5x5 Lockout)     ⏱ 02:14:38     [Discord] [Rules] |
+-----------------------------------------------------------------------------+
|  PLAYER 1 (Blue) : 7 squares  |  VS  |  PLAYER 2 (Coral) : 6 squares        |
+---------------------------------------------------+-------------------------+
|                                                   |  ACTIVITY & PROOF FEED  |
|  +---------+---------+---------+---------+------+ |  ---------------------  |
|  | [Game]  | [Game]  | [Game]  | [Game]  | [Gm] | |  21:42 Alex claimed     |
|  | Open a  | 1v1 Win | Kill an | Beat    | Pet  | |  "Kill an Ally" in      |
|  | chest   | (Rival) | ally    | Boss 1  | dog  | |  Helldivers 2 [📷 View] |
|  | [BLUE]  |         | [BLUE]  | [CORAL] |      | |                         |
|  +---------+---------+---------+---------+------+ |  21:35 Sam claimed      |
|  | ... 5x5 interactive grid ...                 | |  "Win 1v1" in           |
|  | Hover: shows game art, difficulty, &         | |  Rocket League          |
|  | "Launch in Steam" button                     | |                         |
|  +----------------------------------------------+ |  ---------------------  |
|                                                   |  FILTER BY GAME:        |
|  [ My Claims ]  [ Unclaimed ]  [ PvP Only ]       |  [All] [RL] [HD2] [RoR] |
+---------------------------------------------------+-------------------------+
```

6. **Post-Match Recap (`/match/:id/summary`)** — Winner banner, highlighted winning Bingo line, match timeline replay, screenshot proof gallery, stats (fastest claim, hardest square), and 1-click **Rematch with Same Pool**.

---

## 7. Recommended Tech Stack & System Architecture

Designed to stay **small, fast to build, low-cost (free-tier friendly)**, and maintainable by 1–2 developers.

### 7.1 Tech Stack
| Layer | Recommended Choice | Why |
| :--- | :--- | :--- |
| **Framework** | **Next.js (App Router) + TypeScript** | Unified frontend + API routes, great DX, easy deployment. |
| **Styling & UI** | **Tailwind CSS + shadcn/ui + Lucide Icons** | Rapid clean UI with crisp dark-mode gaming aesthetic. |
| **Database** | **PostgreSQL (via Supabase)** | Relational schema for games/matches/squares + JSONB for metadata. |
| **Real-Time Sync** | **Supabase Realtime (Postgres Changes + Broadcast)** | Instant bingo board updates, live vetoes, presence indicators without running a separate WebSocket server. |
| **File Storage** | **Supabase Storage** (or Cloudflare R2) | Stores optional proof screenshots with automatic TTL cleanup (e.g., 30 days). |
| **ORM** | **Drizzle ORM** | Lightweight, type-safe SQL queries, great for complex intersection joins. |
| **Auth** | **Custom Lucia / Auth.js + `openid` (Steam) + Epic OAuth 2.0** | Clean handling of Steam's OpenID 2.0 alongside standard OAuth 2.0 providers. |
| **Game Metadata** | **Steam Web API + IGDB API** | Steam provides ownership/achievements; IGDB provides unified cross-store IDs, tags, genres, and game modes. |
| **AI Challenge Engine** | **Gemini API (e.g. `gemini-2.5-flash`) via Structured JSON** | Fast, low-cost, schema-validated game-specific objective generation with built-in proof hints; cached in Postgres to minimize API spend. |
| **Hosting** | **Vercel + Supabase** | Zero-ops deployment; free-tier friendly for friends, scales cleanly to public launch. |

### 7.2 High-Level Architecture

```mermaid
flowchart TD
    U1["Player 1 Browser"] <-->|"HTTPS + Realtime WS"| APP["Next.js Webapp\n(UI + API Routes)"]
    U2["Player 2 Browser"] <-->|"HTTPS + Realtime WS"| APP

    APP -->|"SQL (Drizzle)"| DB[("PostgreSQL\n(Supabase)")]
    APP -->|"Mandatory Proof WebP"| STORE[("Supabase Storage\n(Screenshots)")]
    DB -->|"Realtime Broadcast"| U1
    DB -->|"Realtime Broadcast"| U2

    APP -->|"OpenID 2.0 + Web API"| STEAM["Steam API\n(Owned Games & Achievements)"]
    APP -->|"OAuth 2.0 (Identity)"| EPIC["Epic Account Services"]
    APP -->|"Metadata & Cross-Store IDs"| IGDB["IGDB API\n(Cached in Postgres)"]
    APP -->|"Structured JSON Generation"| LLM["LLM API\n(AI Objective Generator)"]
    APP -.->|"Optional Async Alerts + Proof"| DISCORD["Discord Webhooks"]
```

---

## 8. Database Schema Design

```mermaid
erDiagram
    USERS ||--o{ LINKED_ACCOUNTS : connects
    USERS ||--o{ USER_GAMES : owns
    CANONICAL_GAMES ||--o{ USER_GAMES : referenced_by
    CANONICAL_GAMES ||--o{ GAME_OBJECTIVES : has_curated
    MATCHES ||--o{ MATCH_PLAYERS : includes
    USERS ||--o{ MATCH_PLAYERS : joins
    MATCHES ||--o{ BOARD_SQUARES : contains
    CANONICAL_GAMES ||--o{ BOARD_SQUARES : assigned_to
    MATCHES ||--o{ MATCH_EVENTS : logs

    USERS {
        uuid id PK
        string display_name
        string avatar_url
        timestamp created_at
    }

    LINKED_ACCOUNTS {
        uuid id PK
        uuid user_id FK
        string provider "steam | epic | discord"
        string provider_account_id
        string display_name
        timestamp last_synced_at
    }

    CANONICAL_GAMES {
        uuid id PK
        int igdb_id UK
        int steam_appid
        string epic_slug
        string title
        string cover_url
        jsonb genres
        jsonb tags
        jsonb game_modes
        int est_completion_mins
        timestamp metadata_updated_at
    }

    USER_GAMES {
        uuid user_id FK
        uuid canonical_game_id FK
        string source "steam | epic_import | epic_manual"
        int playtime_mins
        boolean is_ready_installed
        timestamp synced_at
    }

    OBJECTIVE_TEMPLATES {
        uuid id PK
        string title
        string description
        string category "loot | combat | chaos | pvp | coop | progression"
        int difficulty "1 | 2 | 3"
        jsonb duration_tiers "1h | 2-3h | weekly"
        jsonb required_tags
        jsonb excluded_tags
        boolean requires_pvp
        boolean is_async_safe
    }

    GAME_OBJECTIVES {
        uuid id PK
        uuid canonical_game_id FK
        string source "llm_generated | steam_achievement | curated"
        string external_id "steam api_name if achievement"
        string title
        string description
        string proof_hint "what screenshot must show"
        boolean is_deterministic "true only for API-verifiable squares"
        int difficulty
        jsonb duration_tiers
        boolean requires_pvp
        boolean is_async_safe
        string ai_model
        int upvotes
        int downvotes
        timestamp created_at
    }

    MATCHES {
        uuid id PK
        string invite_code UK
        uuid host_user_id FK
        string status "lobby | veto | active | paused | completed"
        string duration_preset "1h | 2-3h | weekly"
        int duration_seconds
        string ruleset "lockout | blackout | classic"
        string game_spread "single | playlist | chaos"
        int grid_size "3 | 5 | 6"
        int vetoes_per_player
        int deterministic_ratio_pct "0-100 pct Steam achievement mix"
        string discord_webhook_url
        uuid winner_user_id
        timestamp started_at
        timestamp ends_at
    }

    MATCH_PLAYERS {
        uuid match_id FK
        uuid user_id FK
        string color "blue | coral"
        int vetoes_remaining
        boolean is_ready
        int score
    }

    BOARD_SQUARES {
        uuid id PK
        uuid match_id FK
        int row_index
        int col_index
        uuid canonical_game_id FK
        string objective_title
        string objective_description
        string proof_hint
        string objective_source "llm | achievement | curated | template"
        boolean is_deterministic "if false, proof_url is REQUIRED to claim"
        string external_achievement_id
        int difficulty
        uuid claimed_by_user_id
        boolean auto_verified
        string proof_url
        string status "open | claimed | disputed"
        timestamp claimed_at
    }

    MATCH_EVENTS {
        uuid id PK
        uuid match_id FK
        uuid user_id FK
        string event_type "claim | unclaim | veto | dispute | proof | chat"
        jsonb payload
        timestamp created_at
    }
```

### Key Query: Computing the Shared Library Intersection
```sql
SELECT cg.*
FROM canonical_games cg
JOIN user_games ug1 ON ug1.canonical_game_id = cg.id AND ug1.user_id = $1
JOIN user_games ug2 ON ug2.canonical_game_id = cg.id AND ug2.user_id = $2
WHERE ($3::boolean = false OR (ug1.is_ready_installed AND ug2.is_ready_installed))
ORDER BY (ug1.playtime_mins + ug2.playtime_mins) DESC;
```

---

## 9. Core API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/auth/steam` & `/api/auth/steam/callback` | Steam OpenID 2.0 login & account linking |
| `GET` | `/api/auth/epic` & `/api/auth/epic/callback` | Epic Account Services OAuth 2.0 login & linking |
| `POST` | `/api/library/steam/sync` | Fetches owned Steam games, maps to canonical games, caches metadata |
| `POST` | `/api/library/epic/import` | Imports Epic games from JSON/CSV (Playnite/Heroic/GDPR) or manual picks |
| `PATCH` | `/api/library/games/:id/ready` | Toggles "Installed / Ready to Play" flag on a game |
| `POST` | `/api/matches` | Creates a new match lobby and returns a 6-char invite code |
| `POST` | `/api/matches/:code/join` | Joins Player 2 to the lobby and computes shared game intersection |
| `POST` | `/api/matches/:id/generate` | Runs the Challenge Generation Engine + Balancer to build the board |
| `POST` | `/api/matches/:id/veto` | Swaps out a specific `(row, col)` square during veto phase |
| `POST` | `/api/matches/:id/ready` | Marks player ready; starts match timer once both players are ready |
| `POST` | `/api/matches/:id/squares/:squareId/claim` | Claims/unclaims a square (**requires `proof_url` when `is_deterministic === false`**), evaluates Bingo win conditions, fires Realtime + Discord webhook |
| `POST` | `/api/matches/:id/verify-steam` | Polls Steam Achievements API for any deterministic (`is_deterministic === true`) squares |
| `POST` | `/api/matches/:id/proof` | Generates signed upload URL (Supabase Storage) for client-compressed WebP proof screenshot |

---

## 10. Edge Cases, Risks & Mitigations

| Risk / Edge Case | Impact | Mitigation |
| :--- | :--- | :--- |
| **Private Steam Profile** | `GetOwnedGames` returns empty list | Detect empty payload and show interactive setup instructions with direct link to Steam privacy settings; allow manual fallback. |
| **No Epic Public Library API** | Can't 1-click fetch Epic library via OAuth alone | Combine Epic OAuth identity + Playnite/Heroic/GDPR import + 60-second Epic Quick-Pick catalog (including Popular Freebies list). |
| **Small Shared Library (e.g., 0–3 games)** | Can't fill 25 unique-game squares | Automatically switch to **Multi-Square-Per-Game** mode, plus show a **"Add Free-to-Play Games"** bar (*Rocket League*, *Apex*, *TF2*, *Fortnite*, *Fall Guys*, *CS2*, *Warframe*) both players can easily grab. |
| **Huge Game Downloads in 1-Hr Mode** | Match wasted downloading a 90 GB game | Require/encourage the **Ready Pool** checklist before board generation and highlight recently played games at the top. |
| **Steam API / IGDB Rate Limits** | Throttling when syncing large libraries (500+ games) | Cache game metadata globally in `canonical_games` (refresh every 30 days). Only fetch IGDB/Store info for unseen `appid`s in batched background jobs. |
| **Non-Game Items in Steam** | Soundtracks/tools appear on Bingo board | Filter out non-game types (`soundtrack`, `dlc`, `tool`, `video`) during ingestion. |
| **Mismatched Objective for a Game** | e.g., "Open a chest" in *Rocket League* | Strict tag gating (`required_tags` + `excluded_tags`), Steam Achievement priority, and the **Pre-Match Veto** system as a safety net. |
| **LLM Cost / Hallucinated Mechanics** | AI invents a mechanic a game doesn't have or spikes API costs | Pass IGDB summary + genres in prompt, cache results per `(game, duration)` in Postgres, let players **Veto** squares pre-match, and auto-prune downvoted objectives. |
| **Screenshot Storage Growth** | Mandatory screenshots fill free-tier storage over time | Client-side compress to WebP (`~150 KB` avg) + automated 30-day TTL lifecycle cleanup for completed matches (keeping final board state & stats forever). |
| **Timezone / Schedule Mismatch (Weekly)** | Players can't play PvP squares simultaneously | Disable synchronous PvP objectives by default in Weekly mode; send Discord webhook notifications (with proof image!) on claims. |

---

## 11. Phased Development Roadmap

### Phase 1: Playable MVP (Weeks 1–3)
**Goal:** Two friends can connect Steam + Epic (OAuth + quick-pick/importers), choose their game spread (`1 game`, `3–5`, or `full chaos`), generate an AI-first Lockout Bingo board, and play live with mandatory screenshot proof.
- [ ] Project scaffold: Next.js (App Router, TS), Tailwind + shadcn/ui, Drizzle ORM, Supabase (Postgres, Realtime, Storage).
- [ ] Steam OpenID 2.0 auth + `GetOwnedGames` library sync (with private-profile guide UX).
- [ ] Epic Account OAuth login + searchable Epic catalog quick-picker + JSON/CSV importer (Playnite / Heroic / Epic GDPR export).
- [ ] IGDB metadata sync for cross-store canonical game matching, cover art, and genres/modes.
- [ ] Shared library intersection + "Ready Pool" picker + configurable Game Spread (`single`, `playlist`, `chaos`).
- [ ] **AI-First Objective Generator** (structured JSON + `proof_hint` + Postgres caching) + genre-template fallback + balanced `3x3` & `5x5` board builder.
- [ ] Lobby invite codes, live Lockout Bingo board, `Ctrl+V` WebP screenshot upload (server-enforced on non-deterministic squares), win-condition detector, and countdown timer.

### Phase 2: Auto-Verification, Vetoes & Weekly Mode (Weeks 4–6)
**Goal:** Mix in auto-verified Steam achievements, polish match flow, and make Weekly Pop-In/Pop-Out shine.
- [ ] Steam Achievements integration (unearned filtering + `is_deterministic = true` auto-verification polling—no screenshot required).
- [ ] Pre-match **Veto & AI Reroll** phase + post-match objective upvote/downvote pruning.
- [ ] Rival **Dispute / Review** flow + live Activity & Proof Feed with lightbox viewer.
- [ ] Weekly Pop-In/Pop-Out mode: async-safe objective filtering, pause/resume, and **Discord Webhook** notifications with embedded proof screenshots.
- [ ] Post-match summary & shareable results card with proof highlight gallery.

### Phase 3: Public Polish & Power Features (Weeks 7+)
**Goal:** Ready for public users, richer replayability, and extra modes.
- [ ] Rate limiting, abuse protection, and automated 30-day screenshot storage cleanup.
- [ ] Optional **AI Vision Referee** toggle for fun automatic proof checks.
- [ ] User profiles: match history, win/loss records, favorite challenge genres.
- [ ] Expanded formats: 2v2 Teams, 3–4 Player Free-For-All Lockout, Custom Manual Square Editor.
- [ ] Optional open-source desktop companion CLI/tray app to auto-detect **installed** Steam + Epic games locally.

---

## 12. Recommended Immediate Next Steps

1. **Register Developer Credentials:**
   - Steam Web API Key (`https://steamcommunity.com/dev/apikey`)
   - Twitch / IGDB API Client ID & Secret (`https://dev.twitch.tv/console`)
   - Epic Games Developer Portal App (`https://dev.epicgames.com/portal`) for OAuth login
   - Gemini API Key (or preferred LLM provider) for structured AI objective generation
   - Supabase Project (free tier gives Postgres + Realtime + Storage)
2. **Design & Test the LLM Prompt:** Validate the structured JSON prompt across 5–10 diverse games (e.g., an FPS, a cozy farming sim, a roguelike, a competitive battler, and a puzzle game) to verify objective creativity and screenshot `proof_hint` quality.
3. **Initialize the Repo:** Scaffold the Next.js + Supabase project in this workspace and build the Steam OpenID → Shared Intersection → AI Board Generation vertical slice first so you can test real matches with a friend right away.
