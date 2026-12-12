# Tempo Rewind & Music Rewind (Year in Review)

An interactive Year-in-Review feature consisting of two dedicated story-driven experiences: **Tempo Rewind** covering everything across Calendar, Tasks, Sprints, and Tiny Experiments, and **Music Rewind** built exclusively for the Music Vault—each presenting animated story slides followed by a complete summary page.

## User Review & Critical Decisions

> [!IMPORTANT]
> All core UX and data rules below reflect your confirmed choices. Two small recommended defaults are highlighted for quick review before implementation begins.

- **Confirmed Presentation Format**: Both **Tempo Rewind** and **Music Rewind** open as a sequential **interactive story slide deck** (progress bar, step-by-step reveals, keyboard/click navigation) and conclude on a **final summary page** uniting all metrics on one scrollable card view.
- **Confirmed Entry Points (Seasonal Header + Year-Round Settings)**:
  - **During December**: A dedicated **Rewind** action appears in the top header directly next to the primary create button (`+ New Event` / `+ New Album` / etc.). On general workspaces it opens **Tempo Rewind**; when viewing the **Music** tab it opens **Music Rewind**.
  - **January through November**: The header trigger hides automatically to keep the top bar uncluttered, while both **Tempo Rewind (All)** and **Music Rewind** remain accessible year-round inside **Settings**.
- **Confirmed Dual Scope**: One **General Rewind** summarizing all Tempo activity across both Working Mode and Hobby Mode, and a completely separate **Music Rewind** dedicated solely to the Music tab.
- **Confirmed Music Grouping Logic**: Albums are grouped into a target year by **year logged or updated** (each album note's file timestamp), paired with dedicated **release-year insights** (top release decade, oldest release, newest release).
- **Recommended Default — Empty-Year & All-Time Fallback**: Because an Obsidian Music index entry without an individual album file has no file timestamp, the year selector will include every calendar year found in user data plus an **All Time** option, and automatically highlight if a specific year has partial/index-only entries.
- **Recommended Default — Quick Year & Rewind Switcher Inside Modal**: When opening either Rewind, a compact top-right year dropdown (`2026`, `2025`, `All Time`) lets you revisit past years cleanly without leaving the story deck.

---

## 1. Overview & Core Concept

- **What It Does**: Transforms existing local Tempo records—calendar events, recurring schedules, completed tasks, sprint cycles, Tiny Experiments pacts and field notes, and Obsidian Music albums/artists—into two curated annual retrospectives:
  1. **Tempo Rewind (Everything)**: Highlights total scheduled focus hours, busiest month and weekday, Work vs. Hobby task completion split, top categories, shipped sprint points, Tiny Experiments pact check-ins, energy impact balance, and current Tiny City era.
  2. **Music Rewind (Music Vault Only)**: Celebrates albums logged during the year, rating tier distribution (using Tempo's red/orange/blue/green color thresholds), highest-rated albums with linked cover artwork, starred favorite tracks, top artists, and release-era discoveries.
- **Target Persona**: Individual Tempo users reflecting on their year at the end of December (or revisiting previous years anytime from Settings) with 100% locally computed, real data.
- **Key Value**: Turns year-round daily logging in Tempo and Obsidian into a rewarding, zero-setup visual retrospective without storing separate tracking telemetry or sending data outside the device.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Seasonal Discovery (December)**:
   - When the local clock is in **December**, a compact **Rewind** button sits in the top bar right beside the primary create button (`New Event`, `New Task`, `New Album`, or `New Pact`).
   - Clicking it while on **Dashboard**, **Calendar**, **Tasks**, **Board**, **Sprints**, or **Experiments** opens **Tempo Rewind** for the current year.
   - Clicking it while inside the **Music** tab opens **Music Rewind** directly.
2. **Year-Round Access (Settings)**:
   - Any month of the year, opening **Settings** reveals a **Year in Review** panel with a target year selector and two action buttons: **Open Tempo Rewind** and **Open Music Rewind**.
3. **Interactive Story Slides (`Slides 1–N`)**:
   - A full-viewport modal backdrop dims the workspace (`bg-black/80`) over a centered wide showcase frame (`max-w-4xl`) styled with the user's active pastel dark theme tokens.
   - Top header row inside the modal displays segmented slide progress bars, the active Rewind title + selected year, a compact year selector (`2026` / `2025` / `All Time`), a **"Jump to Summary"** button, and a Close (`Esc` / `×`) button.
   - Users advance or rewind via **Next / Back** buttons, clicking the left/right edges or progress segments, or pressing `←` / `→` / `Space`.
4. **Final Summary Page (`Last Slide` or `"Jump to Summary"`)**:
   - Presents a structured multi-section year-in-review overview with tabular KPIs, category/mode breakdowns, top highlights (including album cover thumbnails in Music Rewind), and a **Replay Story** button to restart from Slide 1.
   - In **Tempo Rewind**, a concise Music Vault card at the bottom includes a one-click **"Open Music Rewind"** switch for seamless exploration.

### Slide Lineups

- **Tempo Rewind (Everything) — 6 Story Slides + Summary Page**:
  1. **Your Year in Tempo (Overview)**: Total scheduled hours, completed tasks across Work & Hobby, sprints finished, and experiment check-ins logged.
  2. **Calendar & Rhythm**: Busiest month (mini 12-month bar comparison), most active day of the week, and top event category.
  3. **Tasks & Mode Balance**: Tasks completed (`Work` vs. `Hobby` split), completion rate, top priority cleared, and estimated hours saved/planned.
  4. **Sprints & Execution**: Completed sprints count, total story points delivered, and highest-output sprint cycle.
  5. **Tiny Experiments & City Growth**: Total Pacts, `Done` vs. `Skip (Data)` curiosity check-ins, `Fueled` / `Neutral` / `Drained` field note balance, and current Tiny City building level & era.
  6. **Final Summary Page**: Clean single-elevation Bento grid combining all sections, top highlights, and a quick link into **Music Rewind**.

- **Music Rewind (Music Tab Only) — 5 Story Slides + Summary Page**:
  1. **Your Year in Music (Overview)**: Albums logged/updated in the selected year, total rated albums, artists in `Listened` vs. `To Listen`, and total liked & starred tracks (`★`).
  2. **Highest-Rated Standouts**: Podium/showcase of your top-rated albums with linked cover artwork (graceful vinyl disc fallback when no cover is attached) and color-coded ratings.
  3. **Rating Personality & Color Scale**: Distribution across Tempo's four rating tiers rendered with strict semantic color alignment:
     - `7.5 < rating <= 10` (`text-green-400`)
     - `5 < rating <= 7.5` (`text-sky-400`)
     - `2.5 < rating <= 5` (`text-orange-400`)
     - `0 <= rating <= 2.5` (`text-red-400`)
  4. **Release-Year Insights & Eras**: Favorite release decade (e.g., `2010s`, `1990s`), oldest release explored, newest release explored, and release-decade bar breakdown.
  5. **Top Artists & Starred Tracks**: Most logged artists of the year and highlighted `★` favorite songs across those albums.
  6. **Final Music Summary Page**: Complete year-in-review poster card featuring cover art mosaic (up to 4 top covers), tier counts, release-era badge-free text metrics, and **Replay Story**.

### Visual Identity, Typography & Restraint

- **Theme Fidelity**: Inherits the active pastel dark theme CSS variables (`--theme-canvas`, `--theme-surface-1` through `--theme-surface-4`, `--theme-accent`) so **Tempo Rewind** follows Working Mode's palette and **Music Rewind** follows Hobby Mode's palette (or whichever mode launched it).
- **Typography & Tabular Discipline**: Preserves Tempo's `Plus Jakarta Sans` display headings (`clamp(1.75rem, 3vw, 2.75rem)` with `text-wrap: balance`), `DM Sans` body copy, and `JetBrains Mono` with `font-variant-numeric: tabular-nums` on every metric, percentage, rating, and month bar.
- **Anti-Slop & Cleanliness**:
  - **Zero-Pill Metadata**: Dates, release years, counts, and artist names use clean inline text separated by `·` or `/`—no pill badges or bordered tags.
  - **Single-Elevation Depth**: Flat dark cards with subtle `1px` borders (`border-white/[0.08]`), generous padding, and hairline dividers rather than nested card boxes or thick left accent bars.
  - **Strict Real Data**: Every metric is derived exclusively from stored local records; empty years show a clear, helpful message explaining what data populates each Rewind.
- **Motion & Accessibility**: Slide transitions animate only compositor properties (`transform` and `opacity` within `<= 200ms`), respect `prefers-reduced-motion`, expose `focus-visible` outlines, and use `cursor: pointer` across all clickable slide/summary controls.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Seasonal Top-Bar Button + Year-Round Settings Access**
  - *Chosen Approach*: Show the **Rewind** button next to the primary create CTA in the top bar only during December (`new Date().getMonth() === 11`), while keeping both **Tempo Rewind** and **Music Rewind** permanently available in **Settings**.
  - *Why*: Gives Rewind celebratory visibility during December right when users reflect on their year, while keeping the workspace header uncluttered from January through November.
  - *Alternatives Considered*: Showing Rewind permanently in the top bar (adds visual noise for 11 months) or hiding it completely in Settings even in December (easy to miss at year-end).

- **Decision 2: Pure Client-Side Aggregation Over Existing Local Stores**
  - *Chosen Approach*: Compute all General Rewind and Music Rewind statistics on demand in pure memoized TypeScript helpers from already-loaded calendar, task, sprint, experiments, and Music Vault data.
  - *Why*: Tempo already loads the full local JSON store and Music Vault state into memory; computing stats directly ensures zero extra disk writes, instant year switching, and zero data drift or fake counters.
  - *Alternatives Considered*: Persisting separate precomputed annual stats files (unnecessary duplication and risk of getting out of sync when users edit past tasks or albums).

- **Decision 3: Music Year Filtering by `updatedAt` + Release-Date Insights**
  - *Chosen Approach*: Filter Music Rewind albums for a selected year using each album note's `updatedAt` timestamp (when it was logged or updated), while parsing `album.date` (`DD/MM/YYYY`, `MM/YYYY`, or `YYYY`) strictly for **Release-Year & Decade Insights**.
  - *Why*: Listening to a classic 1970s or 1990s album in 2026 should appear in your 2026 Music Rewind, while still letting you discover which release eras you gravitated toward that year. Also provides an **All Time** option when exploring albums without file timestamps.
  - *Alternatives Considered*: Filtering by release year only (would exclude classic albums listened to this year).

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Existing Local Data Stores                      │
│   Calendar / Tasks / Sprints / Experiments   │   Obsidian Music Vault   │
│         (events, tasks, pacts, etc.)         │  (albums + updatedAt)    │
└──────────────────────┬───────────────────────┴─────────────┬────────────┘
                       │                                     │
                       ▼                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    Pure Rewind Aggregation Layer                        │
│  • Year & All-Time Extraction (available years from all records)        │
│  • General Rewind Engine (calendar hours, Work/Hobby tasks, sprints,    │
│    experiments, Tiny City progress, monthly rhythm)                     │
│  • Music Rewind Engine (logged-year filter, rating tiers, release       │
│    decades/extremes, top artists, starred tracks)                       │
└──────────────────────┬───────────────────────┬──────────────────────────┘
                       │                       │
        ┌──────────────┴───────────┐           │
        ▼                          ▼           ▼
┌───────────────────┐     ┌───────────────────────────────────────────────┐
│   Launch Triggers │     │       Interactive Rewind Story Modal          │
│                   │     │  • Top Bar: Year Picker, Progress Segments,   │
│ • Header Bar      │────▶│    Jump to Summary, Close (Esc)               │
│   (December only, │     │  • Animated Story Slides (← / → / click)      │
│   context-aware)  │     │  • Final Bento Summary Page + Replay Story    │
│ • Settings Modal  │────▶│  • Cross-link: General ↔ Music Rewind         │
│   (Year-round)    │     └───────────────────────────────────────────────┘
└───────────────────┘
```

### Data Model & State

- **Input Entities (Read-Only)**:
  - **Calendar Events**: Expanded across the target year (respecting `recurrence` and `excludedDates`) to measure total scheduled hours, event count, top category, busiest month, and busiest weekday.
  - **Tasks**: Grouped by completion/update/due year (`updatedAt` / `dueDate` / `createdAt`), splitting `mode: 'work'` vs. `mode: 'hobby'`, priority counts, and estimated focus minutes.
  - **Sprints**: Filtered by target year (`startDate` / `endDate`), counting completed sprints and completed story points.
  - **Tiny Experiments**: Aggregates `pacts`, `checkIns` (`done` vs. `skipped-data`), `fieldNotes` (`fueled` / `neutral` / `drained`), `plusMinusNext` reviews, and current Tiny City era/level.
  - **Music Vault**: Uses `updatedAt` (file mtime) for year membership and `date` (`DD/MM/YYYY`, `MM/YYYY`, `YYYY`) for release-year/decade analytics, preserving `rating` (with `getMusicRatingColorClass`), `coverUrl`, `artistName`, and `likedSongs` (`starred`).
- **UI State (Modal Controller)**:
  - `rewindModal: { open: boolean; kind: 'general' | 'music'; year: number | 'all' }`: Managed in the root workspace shell so both the seasonal Header button and the year-round Settings panel open the exact requested Rewind cleanly.
  - `slideIndex: number` (`0 .. totalSlides - 1`, where the final index is the **Summary Page**): Resets to `0` when changing Rewind kind or year.

### Interactive Component & State Mapping

- **Seasonal Header Trigger**: Checks `new Date().getMonth() === 11` (December). When true, renders a compact **Rewind** button right next to the primary create button; clicking it opens `kind: 'music'` when `workspaceMode === 'music'` and `kind: 'general'` on all other tabs.
- **Settings Rewind Panel**: Always visible inside Settings regardless of month, offering a year dropdown (populated from active years + current year + `All Time`) and two buttons (**Open Tempo Rewind** and **Open Music Rewind**) that close Settings and launch the selected story modal.
- **Story Deck Navigation & Keyboard Handling**: Supports `ArrowRight` / `Space` (next slide), `ArrowLeft` (previous slide), `Escape` (close modal), direct clicks on progress bar segments, **"Jump to Summary"**, **"Replay Story"**, and a **Switch to Music Rewind / General Rewind** toggle inside the summary/header for effortless switching.
- **Empty & Partial Data Handling**: When a selected year has zero matching items (or when the Obsidian Music Vault folder is not connected on the current host), slides gracefully render clear empty-state guidance and allow switching to **All Time** or another year with data.
