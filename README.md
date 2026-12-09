# Tempo — Personal Productivity, Obsidian Music & Tiny Experiments Hub

A high-contrast dark mode desktop and web application uniting **Calendar**, **Tasks**, **Kanban Board**, **Sprints**, an **Obsidian Music Vault** manager, and a **Tiny Experiments Lab** — all backed by atomic local JSON and Markdown filesystem storage.

## Workspaces & Features

### 1. Calendar (`1`)
- **Day, Week & Month Views**: Switch with `D`, `W`, `M`, jump to today with `T`, and navigate periods with arrow keys.
- **Focused Daytime Timeline (07:00–24:00)**: Starts at **7:00 AM** by default so overnight hours stay out of the way, with a one-click **`07–24h` / `00–24h`** toggle in the top-left gutter to expand early hours when needed.
- **Drag-to-Schedule & Resize**: Click and drag across any slot to create events, drag blocks across days/times to reschedule, or drag the bottom edge to resize duration.
- **Recurring Events & Task Overlays**: Supports daily, weekday (Mon–Fri), and weekly recurrence (`This occurrence only` vs. `Entire series` edits), plus optional Due Tasks overlay and two-way time-block syncing.

### 2. Tasks, Board & Sprints (`2`, `3`, `4`)
- **Tasks (`2`)**: Priority levels (`Urgent` to `Low`), due dates, time estimates, sprint points, labels, checklists/subtasks, and one-click Calendar time-blocking.
- **Kanban Board (`3`)**: Customizable columns with drag-and-drop workflow stages.
- **Sprints (`4`)**: Plan, activate, and close sprint cycles with progress tracking and backlog rollover for incomplete items.

### 3. Music — Obsidian Vault Manager (`5`)
- **Direct Local Markdown Sync**: Pre-configured for your Obsidian Music folder (`Artistas.md`, `Álbuns.md`, `Artistas/*.md`, `Álbuns/*.md`) with an editable vault path and safe atomic writes.
- **Auto-Linking**: Adding or editing an album automatically updates `Álbuns.md` and creates/updates the corresponding artist note and `Artistas.md` index.
- **Decimal Ratings & Starred Favorites**: Rate albums from `0` to `10` (with decimals like `8.5` saved directly as `Rating: X/10`) and star favorite tracks (`★`) on `Liked Songs` lines.
- **Rankings & Listening Sessions**: Browse albums sorted by highest/lowest rating, date listened, most starred/liked songs, or alphabetical order, and schedule listening sessions straight to Calendar or Tasks.

### 4. Tiny Experiments Lab (`6` + Sidebar Companion)
Built around Anne-Laure Le Cunff’s *Tiny Experiments* methodology:
- **Self-Anthropology Field Notes & Unlearning Scripts**: Capture curiosity sparks, mood shifts, and energy tags (`Fueled`, `Neutral`, `Drained`) from the Lab or the Sidebar quick-capture bar; examine **Sequel**, **Crowd-Pleaser**, and **Epic** cognitive scripts and turn reframes directly into Pacts.
- **PACT Framework & Growth Loops**: Build `"I will [action] for [duration]"` experiments with **Chronos vs. Kairos** energy alignment (`Deep Focus`, `Gentle`, `Social`), neutral `Done` / `Skip (Data)` check-ins (zero streak-shame), and **Persist / Pause / Pivot** decisions.
- **Resistance Triple-Check**: Diagnose procrastination through **Head** (cognitive clarity), **Heart** (emotional resistance), and **Hand** (practical setup) with optional one-click Pact adjustments.
- **REACT & IMPACT (Plus-Minus-Next + Obsidian Export)**: Run `+` / `-` / `->` reviews, spawn follow-up Pacts, and copy, download, or export structured Markdown notes directly into a chosen Obsidian folder.
- **Zero-Shame Progress Visuals**: Toggle between **Only City**, **Only Graph**, **Both**, or **Nothing** to view the 4-district **Evolving Tiny City** and the 26-week **GitHub-style Curiosity Contribution Grid** (progress never decays on quiet days).
- **Calendar & Task Integration**: Link any Pact to recurring Calendar blocks or Tasks.

### Desktop, Auto-Updates & Shortcuts
- **Dedicated Electron Window**: Frameless dark desktop window with titlebar controls, single-instance lock, and custom Tempo icon (`electron/assets/icon.ico` & `icon.png`).
- **Automatic In-App Updates**: Installed Windows builds (`NSIS` setup) silently check GitHub Releases, download updates automatically in the background, and install on quit (or immediately via the titlebar **Restart** button) while preserving all local data in `userData`.
- **Local System Storage**: All workspace data saves atomically to `./data/calendar.json` (or OS `userData` when packaged as `.exe`), with full `.json` backup/restore and `.ics` calendar export.
- **Keyboard Shortcuts**: `1`–`6` switch workspace tabs, `N` creates a new item for the active workspace, `D`/`W`/`M`/`T`/arrows control Calendar navigation, and `/` focuses search.

---

## Automatic Releases (GitHub Actions)

Every push to `main` automatically triggers `.github/workflows/release.yml`, which bumps the patch version, compiles Tempo on Windows, and publishes the updated installer and `latest.yml` to **GitHub Releases** (`Goncalo-Dias-Rodrigues/Personal_Hub`).

> Make sure **Settings → Actions → General → Workflow permissions** is set to **Read and write permissions** on GitHub so the workflow can push version tags and publish releases.

---

## Running Locally (After Cloning from GitHub)

### 1. Install core dependencies
```bash
npm install
```

### 2. Launch as a Dedicated Desktop Window (Recommended)
Install Electron locally as a dev tool, then launch Tempo in its own desktop window:
```bash
npm install --save-dev electron electron-builder
npm run electron:dev
```

### 3. Build a Standalone Windows `.exe` Manually (Optional)
After installing `electron` and `electron-builder` above:
```bash
npm run dist:win
```
Your installer and portable `.exe` (with the custom Tempo icon) will be output to `./release/`.

### 4. Run in Local Server Mode (Optional)
```bash
npm run dev
```
Then open `http://localhost:3000`. Workspace data is persisted inside `./data/calendar.json` (configurable via `DATA_DIR` in `.env`).

