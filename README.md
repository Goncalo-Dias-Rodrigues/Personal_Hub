> **Transparency Note (AI-Built / Vibe-Coded Project):**
> This entire project was—and continues to be—**100% built by AI ("vibe-coded")** via natural-language prompts for personal day-to-day use. It is **not** intended to represent hand-written code or manual software engineering work.

> **Copyright Notice (Personal Use Only — All Rights Reserved):**
> All files in this repository are **Copyright © 2026 Gonçalo Dias Rodrigues — All Rights Reserved** (see [`LICENSE`](./LICENSE)). Anyone may download and run the unmodified app for **personal, non-commercial use**, but copying, modifying, redistributing, rebranding, or commercial use is strictly prohibited.

> **Disclaimer (Independent Project — Purely Coincidental Similarity):**
> **Tempo** is an independent, non-commercial personal project. Nothing in this app—including its name, design, or features—was copied from or built as a remake or official version of any existing app or product. It is **not** affiliated with, endorsed by, or connected to any company or commercial software; any similarity in name or appearance to another application is **purely coincidental**.

# Tempo

**A local-first, dark-mode desktop and web hub that brings Work productivity, Personal Finance Sheets, Creative Writing, Obsidian music tracking, and Tiny Experiments together in one place.**

---

## Why I Built Tempo

Before Tempo, my daily workflow was scattered across too many separate apps—a calendar here, a task and sprint board there, spreadsheets for tracking money, Obsidian notes for music, another editor for writing, and separate trackers for personal experiments. Trying to connect those tools or modify rigid third-party apps to fit how I actually work and think was slow and frustrating.

So I asked AI to combine **everything I needed—and every new idea I wanted to try—into a single custom app**. Tempo is the result: one cohesive, local-first workspace with **Work Mode** and **Hobby Mode** under the same roof, built for fast iteration, full customization, and zero cloud lock-in.

---

## Dual-Mode Architecture (`Work · Hobby`)

Click the top-left **Tempo (`Work · Hobby`)** switcher to flip between modes with a 3D cube tab animation and independent pastel dark themes. You can reorder any tab per mode in **Settings** (keeping **Dashboard** fixed first), and the header's **Rewind** and **New** buttons automatically compact to icons if the tab bar reaches them:

| **Working Mode (`1`–`7`)** | **Hobby Mode (`1`–`5`)** |
| :--- | :--- |
| **Dashboard** — Today's Calendar, Tasks, Sprints & Experiments | **Dashboard** — Today's Calendar, Hobby Tasks, Music Vault & Writing Studio |
| **Calendar** — Daytime planner with drag-to-schedule, resizing & recurring series | **Calendar** — Full schedule with Hobby-filtered due-task overlays & time-blocking |
| **Tasks** — Work backlog with priorities, subtasks, estimates & sprint points | **Tasks** — Dedicated Hobby queue separated via the Work/Hobby super-tag |
| **Board** — Customizable drag-and-drop Kanban workflow | **Music** — Obsidian Markdown sync, rankings & OKLAB wallpaper generator |
| **Sprints** — Sprint planning, cycle progress & incomplete-item rollover | **Writing** — Word/Docs-style creative writing studio with Story Bible & snapshots |
| **Experiments** — Tiny Experiments Lab + 100-state evolving Tiny City | *(Plus seasonal **Tempo Rewind** & **Music Rewind** every December)* |
| **Sheets** — Dynamic Personal Finance Tracker with Google Sheets import/export | |

---

## Features

### 1. Personal Finance Sheets *(Working Mode → Tab `7`)*
A dynamic personal finance workbook built to expand automatically over time instead of relying on static spreadsheet rows.

- **Dynamic Timeline, Accounts & Savings Goals**: Months automatically extend from your configured start month through the current month and any future-dated entries. Add, rename, or archive accounts (`MB Way`, `Cash`, bank accounts, etc.) and savings goals (`Free` plus custom targets) at any time.
- **Four Movement Types & Inline Editing**: Track `Income`, `Expense`, `Transfer` (between accounts), and `Reserve` (allocating funds between `Free` and savings goals) with real-time validation and reconciliation checks.
- **Income Percentage Splits (`Split by %`)**: On both one-off **Income** movements and **Monthly Recurring Rules**, split amounts across multiple savings goals (including `Free`) by percentage with live EUR previews and exact cent-remainder rounding. Includes **Equal Split**, **100% Free** reset, and an **Auto-assign remainder to Free** toggle—propagating cleanly through balances, goal progress, filters, and `.xlsx` / `.csv` / `.json` exports.
- **Monthly Recurring Rules**: Define salaries, rent, subscriptions, or automatic goal transfers (with optional percentage goal splits) once and materialize due monthly occurrences as new months arrive.
- **Charts, Progress & Proactive Alerts**: Inspect SVG monthly cashflow and account-balance trajectory charts, goal progress bars, and automated alerts for negative balances, low-balance thresholds, over-allocated reserves, reached goals, and pending recurring items.
- **Google Sheets Import & Export**: Import pre-filled Google Sheets workbooks (`.xlsx`), `.csv`, pasted TSV tables, or structured `.json` templates (recognizing both Portuguese and English columns/types) with preview, duplicate detection, `Merge` or `Replace` modes, and multi-tab `.xlsx`, `.csv`, or `.json` export.

### 2. Creative Writing Studio *(Hobby Mode → Tab `5`)*
A distraction-free editor tailored for stories, drafts, and outlines, styled like Word or Google Docs so you can focus on writing with **zero Markdown syntax required**.

- **Manuscript Hierarchy (Projects → Chapters → Scenes)**: Organize multi-chapter stories and standalone drafts in a collapsible Binder, reorder chapters and scenes, rename chapters inline, and track scene status (`Outline`, `Draft`, `Revising`, `Final`).
- **Visual WYSIWYG Formatting (TipTap)**: Toolbar controls for `Normal text`, `Chapter Title` (`H1`), `Heading 2`, `Subheading` (`H3`), Bold, Italic, Underline, Strikethrough, Highlight, Left/Center/Right/Justify alignment, Bullet & Numbered Lists, Blockquotes, Scene Break dividers, Smart Typography, and Undo/Redo.
- **Reading Comfort Controls**: Switch between **Serif** (*Lora*), **Sans** (*DM Sans*), and **Mono** (*JetBrains Mono*), and adjust font size from `14px` to `23px`.
- **Focus Mode & Typewriter Scrolling**: Collapse all side panels (`Esc` to exit) and enable **Typewriter Scrolling** to keep the active line vertically centered, accompanied by a quiet bottom progress strip.
- **Side-by-Side Companion Drawer**:
  - **Outline & Notes**: Scene outline beats, scratchpad notes, chapter arc summary, linked Story Bible cards, and a collapsible Full Project Outline.
  - **Story Bible**: Searchable **Character**, **Setting / Location**, **Worldbuilding / Lore**, and **Plot Thread** cards linkable directly to scenes.
  - **Draft Snapshots**: Save manual or automatic revision checkpoints, inspect them with a **Formatted Preview** or **Paragraph Diff**, and restore any snapshot in one click (automatically creating a safety snapshot of your current draft first).
- **Goals, Scheduling & Export**: Live word count, reading time (`~225 wpm`), daily word goals, manuscript targets, one-click Calendar writing-session scheduling, lossless storage in `./data/writing-store.json`, and single-file or full-project folder sync (**Chapters + Manuscript + Outline & Story Bible**) in `.html` (Word-compatible), `.md`, or `.txt`.

### 3. Obsidian Music Vault Manager *(Hobby Mode → Tab `4`)*
A visual album library built directly on top of a plain-text Obsidian Music folder.

- **Direct Atomic Markdown Sync**: Reads and writes `Artists.md`, `Albums.md`, `Artists/*.md`, and `Albums/*.md` (plus backward-compatible legacy vault detection) with an editable vault path and atomic writes.
- **Auto-Linking**: Adding or editing an album automatically updates `Albums.md` and creates or updates the matching artist note and `Artists.md` index (`### Listened` / `### To Listen`).
- **Release Dates, Decimal Ratings & Starred Tracks**: Preserves release dates (`DD/MM/YYYY`, `MM/YYYY`, or `YYYY`), saves color-coded `0–10` decimal scores (`Rating: 8.5/10`), supports **bulk-pasting** tracks into `Liked Songs`, and lets you star favorite tracks (`★`).
- **Album Covers & Rankings**: Drag-and-drop or upload cover images (`PNG`, `JPG`, `WEBP`, `GIF` up to 6 MB) stored locally, sort rankings by rating, release date, starred tracks, liked tracks, title, or artist, edit albums in a dedicated modal, and schedule listening sessions straight to Calendar or Tasks.
- **Radial Perceptual OKLAB Wallpaper Generator (`Wallpaper` tab)**: Generates album-cover mosaic wallpapers locally via HTML5 Canvas (no Python required) using perceptually uniform **OKLAB** color averaging, a smooth **radial gradient target map** (Mode 7: white center → saturated color ring → dark edges), and exact global optimal assignment (Hungarian algorithm):
  - **Three Selection Modes**: **10/10 Only** (exclusively `10/10` albums), **Top Rated** (highest-rated albums available up to the grid limit, default `144`), and **All (Descending)** (batches all albums across multiple wallpapers from highest rated down to unrated).
  - **Customization & Export**: Adjustable max albums per wallpaper (presets `36` / `64` / `100` / `144` or custom), resolution (`1920×1080`, `2560×1440`, `3840×2160`, `1080×1920`), tile gap margin, a live 2D radial OKLAB target map preview, and individual or batch PNG download.
  - **Missing-Cover Warnings**: Albums without cover art (or whose image fails to load) are skipped without blocking generation and reported in an expandable warning list where clicking any album opens it directly to upload a cover.

### 4. Tiny Experiments Lab & 100-State Tiny City *(Working Mode → Tab `6` + Sidebar)*
Inspired by Anne-Laure Le Cunff's *Tiny Experiments* methodology—designed around curiosity loops rather than streak pressure.

- **Self-Anthropology & Unlearning Scripts**: Log curiosity sparks and energy tags (`Fueled`, `Neutral`, `Drained`) from the Lab, Dashboard, or Sidebar; inspect **Sequel**, **Crowd-Pleaser**, and **Epic** scripts and convert reframes into Pacts.
- **PACT Loops & Neutral Check-Ins**: Define `"I will [action] for [duration]"` experiments with **Chronos vs. Kairos** energy alignment (`Deep Focus`, `Gentle`, `Social`), `Done` / `Skip (Data)` check-ins, and **Persist / Pause / Pivot** decisions.
- **Resistance Triple-Check**: Diagnose friction across **Head** (clarity), **Heart** (emotion), and **Hand** (setup) with one-click Pact adjustments.
- **REACT & IMPACT (`+` / `-` / `->`)**: Capture structured reflections, spawn follow-up Pacts, and export Markdown notes into a chosen Obsidian folder.
- **100-State Exponential Tiny City & Curiosity Grid**: Toggle between **Only City**, **Only Graph**, **Both**, or **Nothing** to track progress across a 4-district **Evolving Tiny City** (**100 distinct architectural states** across `25` levels × `4` districts and 5 city eras, with a collapsible 25-building atlas) and a 26-week **Curiosity Contribution Grid** that never decays on quiet days.

### 5. Calendar, Tasks, Board, Sprints & Rewind
- **Focused Daytime Calendar (`07:00–24:00`)**: Switch between **Day**, **Week**, and **Month** (`D` / `W` / `M`), jump to Today (`T`), expand early hours via the **`07–24h` / `00–24h`** gutter toggle, drag across slots to create events, drag edges to resize, and edit recurring series (`This occurrence only` vs. `Entire series`).
- **Calendar ↔ Tasks & Kanban Automation**: Optionally auto-create individual linked tasks for each upcoming occurrence of a recurring event (scaled by frequency—daily, weekdays, weekly, biweekly, monthly, quarterly, yearly), link or create tasks directly from a specific occurrence, and automatically move incomplete **due-today** tasks into your Kanban board's **In Progress** column.
- **Work / Hobby Task Super-Tag**: Every task carries an explicit **Work** or **Hobby** mode tag separate from normal categories, keeping Calendar due-task overlays and Dashboards scoped per mode.
- **Kanban Board & Sprints *(Working Mode)***: Customizable drag-and-drop columns, sprint points, active cycle tracking, and automatic rollover for incomplete items.
- **December Rewind**: Unlocks interactive year-in-review slide decks for **Tempo Rewind** (calendar, tasks, sprints, experiments) and **Music Rewind** (top albums, rating spread, release eras, starred tracks) in December—or anytime via **Settings**.

### 6. Themes, Custom Navigation, Backups, Auto-Updates & Desktop App
- **Independent Work & Hobby Themes**: Choose separate pastel dark palettes for Working Mode and Hobby Mode from 6 built-in themes (**Pastel Dark Blue**, **Pastel Dark Lavender**, **Pastel Dark Sage**, **Pastel Dark Rose**, **Pastel Dark Peach**, and **Pastel Dark Mist**).
- **Customizable Tab Order & Adaptive Header**: Reorder workspace tabs independently for Work Mode and Hobby Mode in **Settings** (with **Dashboard** fixed first and number shortcuts updating to match). When the window narrows so the tab bar reaches the right-hand actions, **Rewind** and **New** automatically collapse to compact icons.
- **Automatic & On-Demand Backups**: **Auto-Backup on App Close** (enabled by default) and **Back Up Everything Now** store timestamped snapshots (retaining the latest 30) with manifest counts covering `calendar.json`, `writing.json` (projects, chapters, scenes, outlines, Story Bible, snapshots, and word counts), `sheets.json` (accounts, goals, movements, recurring rules, and percentage splits), `settings.json` (themes, preferences, custom tab orders), Obsidian Music `.md` files, and uploaded album covers.
- **Instant-Hide Close & Safe Background Backup**: Closing the desktop window hides the UI and taskbar icon immediately while finishing the backup in the background. Relaunching Tempo during a backup smoothly cancels shutdown and reopens your window, and any backup failure reopens Tempo with the exact error instead of losing a snapshot.
- **Portable Restore & `.ics` Export**: Pick a custom backup folder, restore snapshots via `Replace` or `Merge`, export/import a single portable `.json` full archive, or export `.ics` calendars.
- **Automatic Desktop Updates (GitHub Releases)**: Packaged Electron builds silently check GitHub Releases for new versions in the background, download updates automatically, and show an **`Update vX.Y.Z ready · Restart`** button in the custom titlebar (or install on quit). Powered by an automated Windows CI release workflow (`.github/workflows/release.yml`) that versions, builds the NSIS installer, and publishes `latest.yml` + blockmap files.
- **Frameless Electron Window**: Opens maximized in a clean dark desktop window with custom window controls, single-instance lock, and custom branding (`npm run icons:generate`) while keeping local `userData`.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Motion, Lucide Icons, TipTap (Rich Text / ProseMirror)
- **Backend & Storage**: Local Node.js + Express API (`server.ts`), atomic filesystem JSON + Markdown + image storage, `exceljs`, `sanitize-html`
- **Desktop Packaging & Updates**: Electron (`electron/main.cjs`), `electron-builder`, `electron-updater` (GitHub Releases)

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `1` – `7` | Switch tabs left-to-right in your configured order (`1`–`7` in Work, `1`–`5` in Hobby) |
| `0` or `H` | Jump straight to the mode's **Dashboard** |
| `N` | Create a new item for the active workspace (event, task, story project, finance movement, etc.) |
| `D` / `W` / `M` | Switch Calendar between Day, Week, and Month views |
| `T` / `←` `→` | Jump to Today or step between Calendar periods |
| `/` | Focus workspace search |
| `Esc` | Exit Focus Mode in the Writing Studio or close open modals |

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
Your installer and portable `.exe` (using the multi-resolution icon generated from `src/assets/images/` via `npm run icons:generate`) will be output to `./release/`.

### 4. Run in Local Server Mode (Optional)
```bash
npm run dev
```
Then open `http://localhost:3000`. All workspace data stays local on disk under `./data/` (`calendar.json`, `writing-store.json`, `sheets-store.json`, `settings.json`, `music-covers/`, and `backups/`—configurable via `DATA_DIR` in `.env`). Packaged desktop builds store data under `%APPDATA%\Tempo\tempo-data\`.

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
