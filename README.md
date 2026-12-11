> **Transparency Note (AI-Built / Vibe-Coded Project):**
> This entire project was—and continues to be—**100% built by AI ("vibe-coded")** via natural-language prompts for personal day-to-day use. It is **not** intended to represent hand-written code or manual software engineering work.

> **Copyright Notice (Personal Use Only — All Rights Reserved):**
> All files in this repository are **Copyright © 2026 Gonçalo Dias Rodrigues — All Rights Reserved** (see [`LICENSE`](./LICENSE)). Anyone may download and run the unmodified app for **personal, non-commercial use**, but copying, modifying, redistributing, rebranding, or commercial use is strictly prohibited.

> **Disclaimer (Independent Project — Purely Coincidental Similarity):**
> **Tempo** is an independent, non-commercial personal project. Nothing in this app—including its name, design, or features—was copied from or built as a remake or official version of any existing app or product. It is **not** affiliated with, endorsed by, or connected to any company or commercial software; any similarity in name or appearance to another application is **purely coincidental**.

# Tempo — Personal Productivity, Hobby & Obsidian Music Hub

A dark-mode desktop and web application with two dedicated modes—**Working Mode** and **Hobby Mode**—uniting a **Today Dashboard**, **Calendar**, mode-tagged **Tasks**, **Kanban Board**, **Sprints**, an **Obsidian Music Vault** manager, and a **Tiny Experiments Lab**, all backed by atomic local JSON, Markdown, image, and snapshot filesystem storage.

## Dual Modes (Work · Hobby)

Click the stacked **Tempo (`Work · Hobby`)** brand switcher at the top-left of the header to flip between modes with a 3D cube tab bar transition and independent pastel dark themes:
- **Working Mode**: **Dashboard**, **Calendar**, **Tasks** (Work tasks), **Board**, **Sprints**, and **Experiments** (`1`–`6`).
- **Hobby Mode**: **Dashboard** (Hobby-only view featuring Today's Calendar, Hobby Tasks, and an expanded Music Vault showcase), **Calendar** (all events with Hobby task overlays), **Tasks** (Hobby tasks only), and **Music** (`1`–`4`).
- **Task Mode Super-Tag**: Every task carries a **Work** or **Hobby** mode tag separate from normal categories, set on creation or switched anytime in the task modal.

## Workspaces & Features

### Dashboard (First Tab — `1`, `0`, or `H`)
- **Command View**: Anchored as the first tab on the left in both modes:
  - **Working Mode Dashboard**: Balanced two-column overview combining **Today's Calendar**, **Today's Tasks**, **Sprints & Board** progress, and **Tiny Experiments** check-ins/field notes.
  - **Hobby Mode Dashboard**: Focused hobby workspace combining **Today's Calendar**, **Hobby Tasks**, and an **Expanded Music Vault** showcase (`To Listen` queue, top-rated albums, and stats).

### Calendar
- **Day, Week & Month Views**: Switch with `D`, `W`, `M`, jump to today with `T`, and navigate periods with arrow keys.
- **Focused Daytime Timeline (07:00–24:00)**: Starts at **7:00 AM** by default so overnight hours stay out of the way, with a one-click **`07–24h` / `00–24h`** toggle in the top-left gutter to expand early hours when needed.
- **Drag-to-Schedule & Resize**: Click and drag across any slot to create events, drag blocks across days/times to reschedule, or drag the bottom edge to resize duration.
- **Recurring Events & Mode-Filtered Task Overlays**: Supports daily, weekday (Mon–Fri), and weekly recurrence (`This occurrence only` vs. `Entire series` edits), plus mode-scoped Due Tasks overlays (`Work` tasks in Working Mode, `Hobby` tasks in Hobby Mode) and two-way time-block syncing.

### Tasks, Board & Sprints
- **Tasks (Work & Hobby)**: Priority levels (`Urgent` to `Low`), **Work / Hobby** super-tag, due dates, time estimates, sprint points, labels, checklists/subtasks, and one-click Calendar time-blocking.
- **Kanban Board** *(Working Mode)*: Customizable columns with drag-and-drop workflow stages.
- **Sprints** *(Working Mode)*: Plan, activate, and close sprint cycles with progress tracking and backlog rollover for incomplete items.

### Music — Obsidian Vault Manager *(Hobby Mode)*
- **Direct Local Markdown Sync**: Pre-configured for an Obsidian Music folder (`Artists.md`, `Albums.md`, `Artists/*.md`, `Albums/*.md`, plus backward-compatible detection of legacy vault files) with an editable vault path and safe atomic writes.
- **Auto-Linking**: Adding or editing an album automatically updates `Albums.md` and creates/updates the corresponding artist note and `Artists.md` index (`### Listened` / `### To Listen`).
- **Album Release Dates**: Parses and saves album dates as **release dates** (`DD/MM/YYYY`, `MM/YYYY`, or `YYYY`) without overwriting blank dates with today's date, with sorting by `Release Date (Newest)` and `Release Date (Oldest)` in Rankings.
- **Album Cover Photos**: Upload or drag-and-drop cover photos (`PNG`, `JPG`, `WEBP`, or `GIF` up to 6 MB) to link them to any album; covers persist locally and display next to album names in the Albums list, Rankings table, album editor, and Dashboard snapshot.
- **Decimal Ratings & Starred Favorites**: Rate albums from `0` to `10` (with decimals like `8.5` saved directly as `Rating: X/10`) and star favorite tracks (`★`) on `Liked Songs` lines.
- **Rankings & Listening Sessions**: Browse albums sorted by highest/lowest rating, release date, most starred/liked songs, or alphabetical order, and schedule listening sessions straight to Calendar or Tasks.

### Tiny Experiments Lab *(Working Mode + Sidebar Companion)*
Built around Anne-Laure Le Cunff’s *Tiny Experiments* methodology:
- **Self-Anthropology Field Notes & Unlearning Scripts**: Capture curiosity sparks, mood shifts, and energy tags (`Fueled`, `Neutral`, `Drained`) from the Lab, Dashboard, or Sidebar; examine **Sequel**, **Crowd-Pleaser**, and **Epic** cognitive scripts and turn reframes directly into Pacts.
- **PACT Framework & Growth Loops**: Build `"I will [action] for [duration]"` experiments with **Chronos vs. Kairos** energy alignment (`Deep Focus`, `Gentle`, `Social`), neutral `Done` / `Skip (Data)` check-ins (zero streak-shame), and **Persist / Pause / Pivot** decisions.
- **Resistance Triple-Check**: Diagnose procrastination through **Head** (cognitive clarity), **Heart** (emotional resistance), and **Hand** (practical setup) with optional one-click Pact adjustments.
- **REACT & IMPACT (Plus-Minus-Next + Obsidian Export)**: Run `+` / `-` / `->` reviews, spawn follow-up Pacts, and copy, download, or export structured Markdown notes directly into a chosen Obsidian folder.
- **100-State Exponential Tiny City & Progress Graph**: Toggle between **Only City**, **Only Graph**, **Both**, or **Nothing** to explore the 4-district **Evolving Tiny City**—featuring **100 distinct states and unique architectural buildings** (`25` levels × `4` districts across 5 city eras, an exponential `~1.23×` per-tier progression curve, and a collapsible 25-building atlas per district)—alongside a 26-week **Curiosity Contribution Grid** (progress never decays on quiet days).
- **Calendar & Task Integration**: Link any Pact to recurring Calendar blocks or Tasks.

### Settings, Themes, Full Backups & Desktop Experience
- **Independent Work & Hobby Pastel Themes**: Open **Settings** (gear icon at top-right) to choose separate pastel dark palettes for **Working Mode** and **Hobby Mode** from 6 themes (**Pastel Dark Blue**, **Pastel Dark Lavender**, **Pastel Dark Sage**, **Pastel Dark Rose**, **Pastel Dark Peach**, and **Pastel Dark Mist**), with secondary surfaces and canvas colors updating dynamically.
- **Stationary Left-Anchored Navigation & Clean Launch**: **Dashboard** stays anchored on the left next to the **Tempo** mode switcher with a sliding highlight, interactive controls display clear pointer feedback, the sidebar starts hidden by default (configurable in Settings), and the Electron desktop window always opens maximized.
- **Persistent Settings File**: Preferences (`appMode`, `themeId`, `hobbyThemeId`, `sidebarDefaultOpen`, `use24h`, `showEarlyHours`, `experimentsVisualMode`, `autoBackupOnClose`, and `backupFolderPath`) are saved to `./data/settings.json` (or `%APPDATA%\Tempo\tempo-data\settings.json` in packaged desktop builds) so settings persist across every launch.
- **Complete Automatic & On-Demand Backups**:
  - **Auto-Backup on App Close** (enabled by default) and **Back Up Everything Now** in **Settings** create complete timestamped local snapshots (keeping the latest 30 snapshots) containing all events, tasks, sprints, experiments, `settings.json`, Obsidian Music `.md` files, album photo links, and the uploaded cover photos themselves.
  - **Manage & Restore** allows choosing a custom backup destination folder, restoring any saved snapshot in one click (`Replace` or `Merge`), exporting/restoring a single portable full-bundle `.json` file (including `.md` files and cover photos), or exporting `.ics` calendars.
- **Dedicated Electron Window & Auto-Updates**: Frameless dark desktop window with titlebar controls, single-instance lock, custom Tempo icon (`electron/assets/icon.ico` & `icon.png`), and silent background updates via GitHub Releases while preserving local data in `userData`.
- **Keyboard Shortcuts**: `1`–`6` switch active mode tabs left-to-right (`0` or `H` also jumps to Dashboard), `N` creates a new item for the active workspace, `D`/`W`/`M`/`T`/arrows control Calendar navigation, and `/` focuses search.

---

## Automatic Releases (GitHub Actions)

Every push to `main` automatically triggers `.github/workflows/release.yml`, which bumps the patch version, builds the Windows installer (`Tempo-Setup-X.Y.Z.exe`), generates `latest.yml`, and publishes both to **GitHub Releases** (`Goncalo-Dias-Rodrigues/Personal_Hub`).

> Make sure **Settings → Actions → General → Workflow permissions** is set to **Read and write permissions** on GitHub so the workflow can push version tags and publish releases.

---

## Running Locally (Personal Use)

### 1. Install core dependencies
```bash
npm install --legacy-peer-deps
```

### 2. Launch as a Dedicated Desktop Window (Recommended)
Install Electron locally as a dev tool, then launch Tempo in its own desktop window:
```bash
npm install --save-dev --legacy-peer-deps electron electron-builder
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
Then open `http://localhost:3000`. Workspace data is persisted inside `./data/calendar.json` alongside `./data/settings.json`, `./data/music-covers/`, and `./data/backups/` (configurable via `DATA_DIR` in `.env`).

---

## Feedback & Bug Reports

Found a bug or something broken in the app or code? You are welcome to open an issue in the repository's **GitHub Issues** tab with steps to reproduce, screenshots, or the affected file/line details so it can be fixed.

---

## Disclaimer & Non-Affiliation

**Tempo** is an independent, non-commercial personal software project built solely for individual day-to-day organization. Neither the app's name nor any part of its interface, features, or code was copied from, cloned from, or created as an official product or remake of any existing application or service. This project has **no affiliation, sponsorship, or endorsement** from any company or third-party app—any resemblance in name, branding, layout, or terminology (including any commercial app named "Tempo") is **purely coincidental**. All third-party product names or methodologies mentioned for compatibility or attribution (such as Obsidian or Anne-Laure Le Cunff's *Tiny Experiments*) belong to their respective owners.

---

## License & Copyright

**Copyright © 2026 Gonçalo Dias Rodrigues. All Rights Reserved.**

Anyone is permitted to **download and run** the unmodified application (from GitHub Releases or cloned locally) strictly for **personal, non-commercial use**, as well as review the public code to report bugs via **GitHub Issues**. However, you may **not** copy, modify, create derivative works from, redistribute, rebrand, sell, or claim this codebase or its assets as your own without explicit prior written permission from the copyright holder. See [`LICENSE`](./LICENSE) for full terms.
