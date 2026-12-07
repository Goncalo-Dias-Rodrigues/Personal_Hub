# Music Ratings, Starred Songs & Album Rankings

Extend Tempo's **Music** workspace so you can rate any album from **0 to 10** (with decimal precision), star favourite songs directly inside **Liked Songs**, and explore all your albums in a dedicated **Rankings** view ordered by rating, date listened, starred/liked counts, or artist/title.

## User Review & Critical Decisions

> [!IMPORTANT] All storage, formatting, precision, and sorting rules confirmed in your answers are reflected directly below.

- **Confirmed — Rating Stored in Album Note**: Album ratings (`0` to `10` with decimal support such as `8.5`) are written directly inside each album's Markdown note as a `Rating: 8.5/10` line below `[[Artist Name]]` (omitted when unrated so existing notes stay clean until rated).
- **Confirmed — Starred Songs on Liked Songs Lines**: Starring a favourite track prepends a `★` marker on that bullet line (`- ★ Song Title` or `- ★ [[Song Title]]`), preserving wikilinks and remaining immediately readable inside Obsidian.
- **Confirmed — Flexible Decimal Precision**: Supports any decimal from `0` to `10` via a numeric input paired with a quick slider and clear/reset control.
- **Confirmed — Ordered Albums Tab (`Rankings`)**: Adds a dedicated **Rankings** sub-tab inside the **Music** view supporting sorting by rating (highest/lowest), date listened (newest/oldest), most starred or liked songs, and alphabetical order by album title or artist.

---

## 1. Overview & Core Concept

- **What It Does**: Turns your Obsidian Music vault into a personal rating & discovery catalog without leaving plain-text Markdown. Every rating and `★` favourite song lives natively inside your `.md` files and immediately feeds a sortable **Rankings** view inside Tempo.
- **Target Audience & Context**: Designed for logging albums after listening and quickly answering questions like *"What were my highest-rated albums this year?"* or *"Which albums had the most ★ standout tracks?"*
- **Key Value**: Zero proprietary database lock-in—Obsidian notes remain human-readable while Tempo provides instant ranking tables, decimal scoring, and one-click favourite toggles.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Rating an Album & Starring Favourite Songs**:
   - In the **Album Template** editor (creating a new album or editing an existing one), a clean **Album Rating (0–10)** control lets you type any decimal score (e.g., `8.5`, `9.4`), scrub a `0–10` range slider in `0.1` steps, or clear the rating back to unrated.
   - Inside **Liked Songs**, every track row now includes a crisp interactive **★ Star** toggle button right beside the existing `[[ ]]` wikilink button. Toggling a star highlights the track in warm amber and updates the live Markdown preview (`- ★ Song`) immediately.
   - Saving writes the updated `Rating:` line and `★` bullets straight to `Álbuns/<Album>.md` while keeping all cross-links (`Álbuns.md`, `Artistas/<Artist>.md`, `Artistas.md`) intact.
2. **Browsing the New `Rankings` Sub-Tab**:
   - Inside **Music**, the segmented workspace switcher becomes **Álbuns | Ouvi | Para Ouvir | Rankings**.
   - Selecting **Rankings** opens a full-width, high-density ordered album table/list view with:
     - **Sort Standard Selector**: `Highest Rated`, `Lowest Rated`, `Newest Listened`, `Oldest Listened`, `Most Starred Songs`, `Most Liked Songs`, `Album (A–Z)`, and `Artist (A–Z)`.
     - **Quick Filters**: `All Albums`, `Rated Only`, and `Has ★ Favourites`, combined with the live search bar.
     - **Ordered Rows**: Rank index (`#1`, `#2`, ...), Album Title, `[[Artist]]`, `DD/MM/YYYY` date, starred `★` count + liked count, decimal rating (`8.5 / 10` highlighted by score tier), and quick actions to **Edit / Rate** or **Schedule Listen**.
     - Clicking any row opens it straight in the **Album Template** editor (or switches back to the editor) so you can adjust its score or star tracks on the spot.

### Visual Identity & Theme

- **Aesthetic Direction**: Preserves Tempo's dark-slate high-contrast palette (`#090D16` canvas, `#0D1320` / `#111827` panels, `#3B82F6` primary accent, warm `#F59E0B` amber reserved strictly for `★` starred tracks and rating highlights).
- **Tabular Numerals & Zero-Pill Discipline**:
  - All ranks (`01`, `02`), decimal ratings (`8.5/10`), dates (`18/08/2026`), and track/star counts use `tabular-nums` (`font-mono-tabular`) so columns align cleanly without jitter.
  - Metadata remains unboxed text with `·` separators rather than rounded pill badges, and cards maintain single-elevation hairline borders (`border-white/[0.08]`).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Plain-Text `Rating: X/10` Line Below Artist vs. YAML Frontmatter**
  - *Chosen Approach*: Place `Rating: X/10` right beneath `[[Artist Name]]` (and omit the line when unrated).
  - *Why*: Matches your existing ultra-clean plain-text album note header (`DD/MM/YYYY` + `[[Artist]]`) without introducing YAML fences or altering existing unrated album notes.
  - *Alternatives Considered*: YAML frontmatter or separate JSON storage; rejected per your preference to store ratings visibly inside the Markdown file itself.

- **Decision 2: Inline `★` Prefix in `Liked Songs:` vs. Separate Section**
  - *Chosen Approach*: Mark starred tracks directly as `- ★ Song` (or `- ★ [[Song]]`) inside `Liked Songs:`, and cleanly parse both `★` and optional `⭐` prefixes.
  - *Why*: Keeps every album's tracklist in one place, makes favourites immediately scannable in Obsidian, and preserves `[[wikilink]]` compatibility.

- **Decision 3: Dedicated `Rankings` Mode Inside Music**
  - *Chosen Approach*: Keep **Álbuns | Ouvi | Para Ouvir** paired with the split Template Editor for fast entry, and give **Rankings** the full content width for scanning, filtering, and comparing ordered albums.
  - *Why*: Multi-column ranking data (rank, score, artist, date, starred tracks) reads much more cleanly in a full-width ordered table than inside a narrow sidebar list.

---

## 4. Technical Architecture & Data Strategy

### System Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│ Music Workspace Sub-Tabs: Álbuns | Ouvi | Para Ouvir | Rankings      │
└───────────────────────────────┬──────────────────────┬───────────────┘
                                │                      │
               ┌────────────────▼────────┐   ┌─────────▼──────────────┐
               │ Split Browser & Editor  │   │ Full-Width Rankings    │
               │  ├─ Decimal Rating 0–10 │   │  ├─ 8 Sort Standards   │
               │  ├─ Liked Songs + ★     │   │  ├─ Rated / ★ Filters  │
               │  └─ Live .md Preview    │   │  └─ Edit / Schedule    │
               └────────────────┬────────┘   └─────────┬──────────────┘
                                │                      │
                                └──────────┬───────────┘
                                           ▼ HTTP /api/music/albums
┌──────────────────────────────────────────────────────────────────────┐
│ Local Music Vault Service                                            │
│  ├─ Parses Rating: X/10 & - ★ track lines                            │
│  ├─ Validates rating ∈ [0, 10] & starred song flags                  │
│  └─ Atomically writes Álbuns/<Album>.md + preserves cross-links      │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & Template Grammar

- **Album Rating (`rating?: number`)**: Optional numeric rating in `[0, 10]` (rounded cleanly up to 2 decimal places if needed, formatted naturally e.g. `8.5` or `10`). Serialized as `Rating: <value>/10` on line 3 of `Álbuns/<Album>.md` when present.
- **Liked Song Item (`{ title: string; wikilink: boolean; starred?: boolean }`)**: Serialized as `- ★ [[Title]]` / `- ★ Title` when `starred` is true, and `- [[Title]]` / `- Title` otherwise.
- **Sort Standards**: Client-side deterministic sorting across all parsed albums supporting:
  1. `rating-desc` (Highest Rated, unrated last)
  2. `rating-asc` (Lowest Rated, unrated last)
  3. `date-desc` (Newest `DD/MM/YYYY` listened first)
  4. `date-asc` (Oldest `DD/MM/YYYY` listened first)
  5. `starred-desc` (Most `★` favourite songs)
  6. `liked-desc` (Most liked songs)
  7. `title-asc` (Album title `A–Z`)
  8. `artist-asc` (Artist name `A–Z`)

### Security Safeguards

- **Strict Server-Side Bounds & Filename Confinement**: Ratings are strictly validated to finite numbers in `[0, 10]`, track titles are stripped of control/newline injection characters, and every file path remains confined inside the configured Music vault directory.
- **Atomic File Writes**: All updated album Markdown notes and cross-linked index files continue writing through serialized temporary-file atomic replacements to protect existing vault data.
- **Safe Text Rendering**: Parsed ratings, starred indicators, and track titles render strictly through React text bindings with zero raw HTML injection.
