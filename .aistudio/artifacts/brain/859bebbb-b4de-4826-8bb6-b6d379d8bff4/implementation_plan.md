# Tempo — High-Contrast Personal Calendar & Daily Scheduler

A keyboard-friendly, high-contrast dark mode calendar application designed for planning your day across **Day**, **Week**, and **Month** views, backed by local filesystem persistence so your schedule lives directly on the machine where the repository is cloned or packaged.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> **Dedicated Desktop Window, App Icon & Local `.exe` Strategy**: The project will ship as a complete desktop application powered by an **Electron native window shell** with a **custom Tempo calendar app icon**, a dedicated dark desktop window frame (with integrated window controls and taskbar/dock icon), single-instance launch protection, and local filesystem JSON persistence (`data/` in the cloned folder or OS user-data directory when packaged as an `.exe`). Because this AI Studio workspace runs inside a Linux web sandbox that cannot display native Windows GUI windows or compile `.exe` binaries directly in-browser, the live preview renders the full app inside the preview frame while every Electron window launcher, custom icon asset, and `.exe` build configuration is bundled in the repository so cloning and running `npm run electron:dev` opens the dedicated desktop window and `npm run dist:win` builds the standalone Windows `.exe`.

- **Confirmed App Shell**: Dedicated native desktop window with custom app icon (no browser tabs or chrome when launched via Electron).
- **Confirmed Views**: Day, Week, and Month views with shared state and instant switching.
- **Confirmed Visual Aesthetic**: Dark mode high-contrast workspace (`#090D16` obsidian canvas, `#131A26` structural surfaces, electric cobalt & amber accents, tabular monospace timestamps).
- **Confirmed Scheduling Capabilities**: Click-and-drag time block creation, color-coded categories, recurring daily/weekly events, and live search + category filtering.

---

### 1. Overview & Core Concept

- **What It Does**: Lets you schedule, inspect, reschedule, and search your daily events across an hourly Day timeline, a 7-day Week grid, and a full Month overview—complete with all-day banners, recurring event series, color-coded categories, and drag-based time blocking.
- **Target Persona**: Individual planners and builders who want a fast, private, distraction-free daily calendar they own locally on their computer rather than a cloud-hosted subscription service.
- **Key Value**: Instant click-and-drag scheduling and unified local disk storage that travels cleanly with your cloned repository or desktop build.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Zero-State & First Schedule**: Opening the app displays today's schedule centered around working hours with a live current-time hairline indicator; if no events exist yet, a subtle empty-state prompt invites you to click "+ New Event" or drag directly across any time slot.
  2. **Click-and-Drag Time Block Creation**: Pressing and dragging vertically on any Day or Week time column highlights a live translucent time-selection ghost block with start/end timestamps (`09:30 – 11:00`), releasing immediately opens the Event Editor pre-filled with that exact date and time window.
  3. **Drag-to-Move & Resize**: Existing time blocks can be dragged to another hour/day or resized from their bottom edge to adjust duration, saving automatically to local disk.
  4. **Recurring Series & Exceptions**: Events can repeat Daily, Weekdays (Mon–Fri), or Weekly (with optional end date or occurrence count). Editing or deleting a recurring occurrence prompts cleanly for *"This occurrence only"* vs. *"Entire series"*.
  5. **Search & Category Filtering**: Typing in the sidebar search box or toggling category checkboxes filters events live across Day, Week, and Month views without losing scroll position.
  6. **Local Backup & Portability**: A compact data drawer/menu lets you export your schedule as a portable `.json` or `.ics` file or import an existing backup anytime.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: High-contrast dark editorial productivity workspace—sharp geometric alignment, crisp 1px borders, zero visual clutter, and clear focal hierarchy.
  - *Color Palette & Mood*:
    - Dominant Canvas (`--background`): Deep Obsidian (`#090D16`, 60% of viewport)
    - Structural Surfaces (`--surface` / `--card`): Midnight Slate (`#111827` and `#161F30`, 30% of viewport) with `1px solid rgba(248, 250, 252, 0.08)` hairline dividers
    - Primary Text & High-Contrast Type: Crisp Alabaster (`#F8FAFC`) and Cool Slate (`#94A3B8`)
    - Action Accent (`--primary`): Electric Cobalt (`#3B82F6`, 10% accent budget) for primary CTAs and selected states, paired with Warm Amber (`#F59E0B`) strictly for the live "Now" time indicator
    - Event Category Palette: Six distinct, high-contrast dark-surface tints (Cobalt, Emerald, Amber, Rose, Violet, Cyan) rendered with subtle translucent fills and crisp 1px all-around category borders (avoiding thick left stripe borders or pill sandwiches)
  - *Typography & Hierarchy*:
    - Display & Section Headings: `Plus Jakarta Sans` (SemiBold 600, optical tracking compensation for dark surfaces)
    - UI & Event Titles: `DM Sans` (Regular 400 / Medium 500, crisp legibility at 13px–15px)
    - Timestamps, Durations & Grid Dates: `JetBrains Mono` with `tabular-nums` so hourly rows (`09:00`, `14:30`) align vertically with zero jitter
  - *Layout & Spatial Composition*:
    - Dedicated desktop window chrome: custom dark frameless titlebar region (draggable window header with minimize, maximize, and close controls when running in Electron, paired with the custom geometric Tempo app icon) seamlessly integrated above the 3-zone workspace header
    - Clean 3-zone top bar: `[App Icon + Brand Wordmark] — [Day · Week · Month view switcher + Today / Prev / Next] — [Primary "+ New Event" CTA]`
    - Fixed `268px` collapsible left sidebar housing the interactive mini month picker, live search input, color-coded category filter toggles (with add/edit category modal), and upcoming agenda summary
    - Full-height scrollable calendar viewport with synchronized sticky day headers and all-day event strip

- **Interactive Feedback & Motion**:
  - Instant optimistic UI updates paired with local disk persistence (`≤ 150ms` hover/press transitions using `cubic-bezier(0.16, 1, 0.3, 1)`).
  - Clean skeleton loading bars on initial fetch, clear inline validation feedback in modals, and a subtle undo toast when deleting or rescheduling an event.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Local JSON File Persistence via Express Backend vs. Browser-Only `localStorage`**
  - *Chosen Approach*: Store events and categories in a local JSON data file on disk (`data/calendar-data.json`, overridable via a `DATA_DIR` environment variable) served by an integrated Node.js/Express API, with client-side optimistic caching.
  - *Why*: `localStorage` is tied to a specific browser profile and port; storing data on the local filesystem ensures your schedule truly persists inside the cloned folder or desktop app data directory across restarts and exports cleanly.
  - *Alternatives Considered*: SQLite native bindings (adds C++ build-tool friction when cloning on Windows) or Firebase cloud auth (contradicts the offline/local-machine requirement).

- **Decision 2: Complete Electron Window Shell & Custom App Icon vs. Browser-Only Web App**
  - *Chosen Approach*: Bundle a dedicated Electron main-process launcher, IPC preload bridge for native window controls (minimize/maximize/close), custom high-resolution Tempo app icon assets (`.png`, `.ico`, `.svg`), and `electron-builder` packaging configuration alongside the React + Express core.
  - *Why*: Ensures the app launches in its own dedicated native window with its own taskbar/desktop icon rather than inside a web browser, while still allowing instant interactive preview inside AI Studio before cloning.
  - *Trade-Off*: Native `.exe` compilation and Electron binary installation (`npm run electron:install` / `npm run dist:win`) run on the user's local machine after cloning so the browser sandbox stays fast and conflict-free.

- **Decision 3: Dynamic Recurrence Expansion Engine with Per-Occurrence Overrides**
  - *Chosen Approach*: Store recurrence rules (`daily`, `weekdays`, `weekly`, `interval`, `until`, `count`, `excludedDates`) on master event records and expand occurrences dynamically for the active Day, Week, or Month date window, creating standalone override records only when editing a single instance.
  - *Why*: Keeps the local JSON store compact, avoids generating thousands of duplicate rows for multi-year weekly events, and supports reliable *"This event only"* vs. *"All events in series"* editing.

---

### 4. Technical Architecture & Data Strategy

- **Architecture & Component Diagram**:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│             Native Desktop Shell (Electron BrowserWindow)               │
│  • Custom Tempo App Icon (Taskbar / Window / .exe Executable Icon)      │
│  • Frameless Dark Window + Preload IPC (Minimize / Maximize / Close)    │
│  • Single-Instance Lock & OS User-Data Directory Resolution             │
│                                                                         │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │                    Calendar Workspace UI (React)                  │  │
│  │                                                                   │  │
│  │  ┌──────────────────┐   ┌──────────────────────────────────────┐  │  │
│  │  │   Top Bar Nav    │   │        Calendar State Context        │  │  │
│  │  │ (View, Today, +) │◄─►│ • Events & Recurrence Engine         │  │  │
│  │  └──────────────────┘   │ • Active Date, View, Search, Filters │  │  │
│  │  ┌──────────────────┐   │ • Optimistic Updates & Undo History  │  │  │
│  │  │  Left Sidebar    │   └──────────────────┬───────────────────┘  │  │
│  │  │ • Mini Calendar  │                      │                      │  │
│  │  │ • Search Input   │   ┌──────────────────▼───────────────────┐  │  │
│  │  │ • Category List  │   │       Active Calendar Viewport       │  │  │
│  │  │ • Import/Export  │   │ • Day View   (24h grid + drag block) │  │  │
│  │  └──────────────────┘   │ • Week View  (7-col + overlap layout)│  │  │
│  │                         │ • Month View (6-row + day drawer)    │  │  │
│  │                         └──────────────────┬───────────────────┘  │  │
│  └────────────────────────────────────────────┼──────────────────────┘  │
└───────────────────────────────────────────────┼─────────────────────────┘
                                                │ Local Loopback REST (/api/*)
┌───────────────────────────────────────────────▼─────────────────────────┐
│                 Embedded Local Express Server (Node.js)                 │
│                                                                         │
│  • Input Schema Validation & Path-Confined Storage Guard                │
│  • Atomic Write Queue (temp file -> rename) to Local Data Directory     │
│  • Serves Dev Preview (Port 3000) or Embedded Production Bundle         │
└───────────────────────────────────────────────┬─────────────────────────┘
                                                │ fs/promises
┌───────────────────────────────────────────────▼─────────────────────────┐
│                Local Filesystem (./data or OS UserData)                 │
│     Portable Event & Category JSON Store (Zero Cloud Dependencies)      │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **Event**: `{ id, title, description, location, date (YYYY-MM-DD), startMinutes (0–1439), endMinutes (1–1440), isAllDay, categoryId, recurrence: { frequency: 'none' | 'daily' | 'weekdays' | 'weekly', interval, endDate?, count?, excludedDates?: string[] }, seriesMasterId?, originalDate?, createdAt, updatedAt }`
  - **Category**: `{ id, name, colorKey ('cobalt' | 'emerald' | 'amber' | 'rose' | 'violet' | 'cyan'), visible: boolean }`
  - **Client UI State**: `currentView ('day' | 'week' | 'month')`, `anchorDate`, `searchQuery`, `selectedCategoryIds`, `modalState (closed | create | edit)`, `dragSelectionState`.

- **Interactive Component & State Mapping**:
  - *Grid Interaction Layer (Day & Week)*: Pointer down on an hourly slot captures start slot (snapped to 15-minute increments); pointer move expands the selection preview; pointer up opens the Event Editor Modal with pre-populated date and time bounds. Dragging an existing event block translates its time/day delta with visual snap guides; dragging its bottom handle adjusts `endMinutes`.
  - *Overlap Layout Engine*: Computes concurrent event clusters within each day column so overlapping events cleanly split column width (`1/N` width offsets) without hiding behind one another.
  - *Recurrence Resolution*: Before rendering any view window `[rangeStart, rangeEnd]`, the expansion utility projects matching recurring master events onto visible dates, skipping any `excludedDates` and prioritizing single-instance overrides.
  - *Security & Integrity Safeguards*:
    - All API payloads are strictly validated for expected types, string lengths, and valid date/time bounds before persisting.
    - Filesystem storage paths are resolved via `path.resolve` and verified to stay strictly within the configured `data/` directory, using atomic temp-file writes to prevent partial JSON corruption.
    - All user-entered event titles, notes, and search strings render exclusively through safe React text bindings.
