# Obsidian Music Workspace (`Music` Tab)

Add a fifth **Music** workspace tab to Tempo that reads, creates, edits, and automatically cross-links your Obsidian Markdown library (`Artistas.md`, `Álbuns.md`, `Artistas/*.md`, and `Álbuns/*.md`), while letting you schedule listening sessions straight to your Calendar or Tasks.

## User Review & Critical Decisions

> [!IMPORTANT] All key workflow, path, and template formatting decisions were confirmed during clarification and are baked into this plan.

- **Confirmed — Automatic Cross-Linking**: Creating or updating an Album automatically writes the album `.md` note, adds `- [[Album]]` to `Álbuns.md`, creates or updates the artist `.md` note under `Artistas/`, and ensures the artist appears under `### Ouvi` in `Artistas.md` (promoting them from `### Para Ouvir` if already queued there).
- **Confirmed — Editable Pre-Filled Vault Path**: Tempo pre-fills `C:\Users\Gdrtu\Documents\Obsidian\Life\Life Long Goals\Música` as the default Music vault folder and lets you edit or test the folder path directly inside the Music workspace.
- **Confirmed — Browsing, Editing & Scheduling**: Beyond creating templates, the **Music** tab lets you browse and edit existing Artists and Albums, move artists between **Para Ouvir** and **Ouvi**, and send listening sessions straight to Tempo's **Calendar** or **Tasks**.
- **Confirmed — Exact Template Formatting**: Album notes follow your exact Markdown structure (`DD/MM/YYYY` date, `[[Artist]]`, blank line, `Liked Songs:`, and `- Song` lines with optional `[[Song]]` wikilink toggles per track), and Artist notes list `- [[Album]]` entries.

---

## 1. Overview & Core Concept

- **What It Does**: Adds a **Music** mode (`5` shortcut) to Tempo's top navigation bar. Inside, you get a dedicated Obsidian Music studio tailored specifically to your `Música` folder structure—eliminating manual copy-pasting across four separate Markdown files every time you listen to a new album or queue an artist.
- **Target Audience & Context**: Built directly for your personal Windows desktop Obsidian workflow inside Tempo (`npm run electron:start` / `Tempo.exe`), while remaining safe and informative if opened from another machine where that local directory does not exist yet.
- **Key Value**: One quick form saves and cross-links every related Obsidian file accurately, keeps `Ouvi` / `Para Ouvir` organized, and connects music discovery to your daily Tempo schedule.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **First Launch & Vault Connection Check**:
   - Opening the **Music** tab automatically scans the configured `Música` path (`C:\Users\Gdrtu\Documents\Obsidian\Life\Life Long Goals\Música` by default).
   - If the folder is reachable, Tempo immediately loads your `Artistas.md` (`Ouvi` and `Para Ouvir`), `Álbuns.md`, and individual artist/album `.md` files.
   - If the path is missing on the current machine (or you want to switch vaults), a clean inline **Vault Folder** bar lets you edit the path, initialize missing `Artistas`/`Álbuns` folders if desired, and retry.
2. **Logging a New Album (Template Builder)**:
   - Clicking **New Album** (or `+` in the top bar) opens a clean editor with: Album Title, Artist (searchable autocomplete from existing `Ouvi` & `Para Ouvir` artists or type a new one), Date (`DD/MM/YYYY`, defaulted to today with a calendar date picker), and an interactive **Liked Songs** list (Enter to add track rows, optional `[[ ]]` wikilink toggle per track, drag/reorder or quick paste).
   - Live Markdown preview shows the exact `.md` output and lists the files that will be updated (`Álbuns/<Album>.md`, `Álbuns.md`, `Artistas/<Artist>.md`, and `Artistas.md`).
   - Saving writes all files atomically and refreshes the library immediately.
3. **Managing Artists (`Ouvi` vs `Para Ouvir`)**:
   - Switch between **Albums**, **Artists (Ouvi)**, and **Para Ouvir** sub-tabs, plus a live search bar filtering by artist, album, or liked song.
   - Clicking any **Artist** or **Album** opens its detail/edit panel so you can update dates, add/remove liked songs, add new albums to that artist, or click **Move to Ouvi** on a queued artist.
4. **Scheduling Listening Sessions**:
   - Any album or `Para Ouvir` artist offers **Schedule Listen** (opens Tempo's Event Modal pre-filled as a Calendar time block) and **Add to Tasks** (opens Tempo's Task Modal pre-filled with a listening task).

### Visual Identity & Theme

- **Aesthetic Direction**: Matches Tempo's dark-slate studio aesthetic (`#090D16` primary canvas, `#0F172A` / `#141C2B` structural panels, `#3B82F6` primary action accent) with high-contrast legibility and editorial restraint.
- **Typography & Tabular Discipline**: Uses Tempo's `Plus Jakarta Sans` / `Outfit` display hierarchy paired with monospace `JetBrains Mono` (`tabular-nums`) for `DD/MM/YYYY` dates, track counts, album counts, and the raw Markdown preview pane.
- **Zero-Pill & Single-Elevation Rules**:
  - Top bar preserves the 3-zone single-row contract: `Tempo — [Calendar | Tasks | Board | Sprints | Music] — [New Album]`.
  - Metadata (release/listen dates, artist names, song counts, `Ouvi` / `Para Ouvir` labels) renders as clean unboxed text separated by `·` rather than pill badges or thick left borders.
  - Interactive filter tabs (`Albums`, `Ouvi`, `Para Ouvir`) use crisp segmented buttons, and panels maintain single-level depth with `1px` hairline borders (`border-white/[0.08]`).

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Direct Filesystem Parsing vs. Duplicated Database Storage**
  - *Chosen Approach*: Read and write your actual `.md` files in the configured Obsidian folder on demand, storing only the vault folder path setting inside Tempo's local store.
  - *Why*: Your Obsidian vault remains the single source of truth—any edits you make directly inside Obsidian appear in Tempo immediately without sync conflicts.
  - *Alternatives Considered*: Mirroring albums/artists inside `calendar.json`; rejected because it would drift out of sync with edits made inside Obsidian.

- **Decision 2: Safe Non-Destructive Markdown Updating**
  - *Chosen Approach*: Append new `- [[Name]]` entries and update `### Ouvi` / `### Para Ouvir` sections in place while preserving existing lines and any trailing note structure.
  - *Why*: Protects existing Obsidian formatting, custom ordering, and trailing lines instead of regenerating whole index files destructively.

- **Decision 3: Seamless Calendar & Task Integration**
  - *Chosen Approach*: Reuse Tempo's existing `EventModal` and `TaskModal` pre-populated with listening session details rather than building separate mini-schedulers.
  - *Why*: Listening blocks immediately appear in your Day/Week/Month calendar and To-Do/Board/Sprints views with full drag-and-drop and completion sync.

---

## 4. Technical Architecture & Data Strategy

### System Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│ Top Bar: Tempo  —  Calendar | Tasks | Board | Sprints | Music  — CTA │
└──────────────────────────────────────────────────────────────────────┘
                                   │
                                   ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Music Workspace View                                                 │
│  ├─ Vault Path Bar (editable path + status + refresh)                │
│  ├─ Library Browser (Albums / Ouvi / Para Ouvir + Search)            │
│  ├─ Detail & Template Editor (Album & Artist forms + Liked Songs)    │
│  └─ Live Markdown Preview + Schedule Listen / Add Task triggers      │
└──────────────┬───────────────────────────────────────┬───────────────┘
               │ HTTP /api/music/*                     │ Pre-filled
               ▼                                       ▼
┌──────────────────────────────────┐   ┌───────────────────────────────┐
│ Local Music Vault Service        │   │ Existing Tempo Store & Modals │
│  ├─ Path confinement & validator │   │  ├─ EventModal (Time Block)   │
│  ├─ Obsidian Markdown parser     │   │  ├─ TaskModal (To-Do / Board) │
│  └─ Atomic file & index writer   │   │  └─ Saved vault path setting  │
└──────────────┬───────────────────┘   └───────────────────────────────┘
               │ Strict confined fs read/write
               ▼
┌──────────────────────────────────────────────────────────────────────┐
│ Local Obsidian Music Folder                                          │
│  ├─ Artistas.md  (### Ouvi / ### Para Ouvir)                         │
│  ├─ Álbuns.md    (- [[Album]])                                       │
│  ├─ Artistas/<Artist>.md                                             │
│  └─ Álbuns/<Album>.md                                                │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & API Surface

- **Vault Configuration (`musicVaultPath`)**: Stored cleanly inside Tempo's local store (`calendar.json`), initialized to `C:\Users\Gdrtu\Documents\Obsidian\Life\Life Long Goals\Música` and updatable via API.
- **Parsed Library Payload**:
  - **Albums**: `title`, `fileName`, `date` (`DD/MM/YYYY`), `artistName`, `likedSongs` (`{ title, wikilink }[]`), `inIndex`, `hasFile`, `rawContent`.
  - **Artists**: `name`, `fileName`, `status` (`ouvi` | `para-ouvir` | `unlisted`), `albums` (`string[]`), `hasFile`, `rawContent`.
- **Music API Endpoints**:
  - Fetch library status, parsed artists, albums, and configured vault path.
  - Update vault folder path (with accessibility validation).
  - Create or update an Album (auto-writes album `.md`, updates `Álbuns.md`, creates/updates artist `.md`, and ensures artist is under `### Ouvi` in `Artistas.md`).
  - Create or update an Artist (writes/updates artist `.md`, updates `Artistas.md` section, and supports moving between `### Para Ouvir` and `### Ouvi`).

### Security Safeguards

- **Strict Path Confinement & Filename Sanitization**: Every artist and album filename is sanitized to strip directory traversal sequences (`..`), path separators, and invalid filesystem characters, and every resolved `.md` path is verified to remain strictly inside the configured Music vault folder before reading or writing.
- **Validated Input & Atomic Writes**: All dates, section targets, song lists, and folder paths are validated on the server and written atomically via temporary files inside a serialized write queue so partial writes cannot corrupt your Obsidian notes.
- **Safe Text Rendering**: Parsed Markdown notes, titles, and track lines are rendered exclusively via React text bindings rather than raw HTML injection.
