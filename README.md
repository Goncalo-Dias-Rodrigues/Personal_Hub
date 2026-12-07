# Tempo — Personal Calendar & Daily Scheduler

A high-contrast dark mode calendar desktop application with **Day**, **Week**, and **Month** views, click-and-drag time block creation, drag-to-reschedule and resize, recurring daily/weekly events, color-coded categories, live search, and local filesystem persistence.

## Features

- **Dedicated Desktop Window & Icon**: Ships with a frameless dark Electron window, integrated titlebar controls, single-instance focus lock, and custom Tempo icon (`electron/assets/icon.ico` & `icon.png`).
- **Day, Week & Month Views**: Switch seamlessly (`D`, `W`, `M`) with synchronized navigation, current-time indicator, and smart side-by-side layout for overlapping events.
- **Drag-to-Schedule**: Click and drag across any time slot in Day or Week view to create an event, drag existing blocks to reschedule, or drag the bottom handle to resize duration.
- **Recurring Events**: Supports daily, weekdays (Mon–Fri), and weekly recurrence with optional end dates or occurrence counts, plus *"This occurrence only"* vs. *"Entire series"* editing and deletion.
- **Local System Storage**: Events and categories save atomically to a local JSON file (`./data/calendar.json` when cloned, or your OS `userData` folder when packaged as an `.exe`). Includes one-click `.json` and `.ics` export/import.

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
npm run electron:start
```

### 3. Build a Standalone Windows `.exe`
After installing `electron` and `electron-builder` above:
```bash
npm run dist:win
```
Your installer and portable `.exe` (with the custom Tempo icon) will be output to `./release/`.

### 4. Run in Local Server Mode (Optional)
```bash
npm run dev
```
Then open `http://localhost:3000`. Events are persisted directly inside `./data/calendar.json` (configurable via `DATA_DIR` in `.env`).
