# Personal Finance Sheets Workspace (Work Mode)

Add a dedicated **Sheets** tab (`7`) inside Tempo's **Work Mode** implementing a dynamic English-adapted version of the attached personal finance tracker (`Gestao_Dinheiro`), featuring auto-expanding months, custom accounts and goals, monthly recurring rules, evolution charts, balance/goal alerts, and lossless import/export for Google Sheets (`.xlsx` / `.csv`) and `.json` files.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> All core product preferences were confirmed during discovery and are locked into this plan:
> - **English UI with Bilingual Import**: All visible tabs, columns, movement types (`Income`, `Expense`, `Transfer`, `Reserve`), and status indicators render in English to match Work Mode, while the importer automatically maps both Portuguese (`Ganho`, `Gasto`, `Transferência`, `Reserva`, `Livre`, `Casa`, `MB Way`) and English headers from existing Google Sheets/Excel files.
> - **Google Sheets File Support (`.xlsx`, `.csv`, `.json`)**: Users can export directly from Google Sheets (`File → Download → Microsoft Excel (.xlsx)` or `.csv`) or import structured `.json` files—with an interactive preview and **Merge** (preserve existing + append new) or **Replace** mode before applying changes.
> - **Fully Dynamic Engine**: Months grow automatically as time progresses or new entries appear (no static 24-month cap), and both **Accounts/Locations** and **Savings Goals** can be added, renamed, reordered, and archived dynamically.
> - **Recurring Movements, Charts & Alerts**: Includes monthly recurring movement rules (salary, rent, automated savings), interactive evolution charts, and proactive balance/goal alerts.
> - **Dedicated Finance Scope**: Focused solely on this Personal Finance Sheets workspace in Work Mode (no generic multi-spreadsheet builder).

---

### 1. Overview & Core Concept

- **What It Does**: Replaces rigid static spreadsheets with a live, local-first financial ledger and planning workspace inside Work Mode (`Sheets`, keyboard shortcut `7`). Every movement automatically updates monthly cashflow summaries, per-account balances, goal allocations, validation checks, charts, and alerts—while remaining 100% compatible with existing Google Sheets / Excel workbooks via import and export.
- **Target Persona**: Built for individual day-to-day money management across multiple wallets (`MB Way`, `Cash`, bank accounts) and savings envelopes (`Free` plus any number of named goals with optional targets).
- **Key Value**: Combines the tabular clarity of a spreadsheet with automatic month growth, recurring entries, zero broken formulas, instant integrity checks, and complete local disk persistence + backups.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Workspace Sub-Views**: Inside **Sheets**, a clean segmented bar switches between four focused views:
     - **Ledger (`Movements`)**: High-density editable spreadsheet grid with quick-add row/modal, inline filtering (month, type, account, goal, search, validation status), and live per-row validation indicators.
     - **Monthly Summary**: Dynamic month-by-month table expanding automatically from the configured start month through the current/latest active month (`Income`, `Expenses`, `Net Flow`, dynamic account columns, `Total`, `In Goals`, `Free`, `Balance Check`), plus a `+ Add Future Month` control for forward forecasting.
     - **Goals & Accounts**: Side-by-side management of dynamic **Goals** (initial balance, current allocated balance, target amount, progress bar, monthly balance matrix) and **Accounts/Locations** (initial balance, live balance, add/rename/archive), plus **Recurring Monthly Rules**.
     - **Overview & Charts**: Cashflow bar/line trends, total balance & account-split trajectory, goal progress breakdown, and active financial alerts.
  2. **Google Sheets Import Flow**: Clicking **Import Sheet** opens a guided modal accepting `.xlsx`, `.csv`, or `.json` files (drag-and-drop or browse). It parses configuration (`startMonth`, initial balances, named goals) and movement records, detects duplicates against existing rows, flags any missing fields, and lets the user pick **Merge (Append New)** or **Replace All** before saving.
  3. **Export Flow**: Clicking **Export** downloads a multi-tab `.xlsx` workbook (compatible with Google Sheets & Excel), a `.csv` ledger, or a structured `.json` file matching the original template schema.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Crisp, single-elevation dark financial workstation aligned seamlessly with Tempo's active Work Mode pastel theme (`--theme-canvas`, `--theme-surface-*`, `--theme-accent*`).
  - *Typography & Tabular Discipline*: `Plus Jakarta Sans` for section titles, `DM Sans` for readable ledger text, and `JetBrains Mono` (`tabular-nums`) for all currency amounts (`€`), dates, and monthly columns so decimal points align vertically.
  - *Zero-Pill & Single-Elevation Rules*: Flat containers with 1px hairline borders (no nested card shadows or pill-badge clutter around metadata). Metadata and validation states render as clean inline text/icons paired with semantic colors—Green (`#16A34A`) for positive net flow / `OK` / reached goals, Amber (`#D97706`) for low balance or incomplete fields, Crimson (`#DC2626`) for negative balances or reconciliation mismatches.
  - *State Completeness*: Dedicated empty state with two clear actions (`Add First Movement` or `Import from Google Sheets`), skeleton loading rows matching table geometry, and live search/filter controls.

---

### 3. Key Product Decisions & Trade-Offs

- **Computed Ledger Engine vs. Cell-Formula Spreadsheet**
  - *Chosen Approach*: Store clean structured records (configuration, accounts, goals, movements, recurring rules) and compute all monthly summaries, goal balances, and cross-checks deterministically on the fly.
  - *Why*: Eliminates broken cell references when inserting rows, adding new accounts/goals, or expanding beyond 24 months, while guaranteeing `sum(accounts) === sum(goals + Free)` integrity.
  - *Alternatives Considered*: Storing raw Excel cell formulas (`A1+B1`); rejected because dynamic accounts, goals, and auto-growing months would constantly break static ranges.

- **File-Based Google Sheets Import (`.xlsx` / `.csv` / `.json`) vs. Live Google OAuth Sync**
  - *Chosen Approach*: Local parsing and export of `.xlsx` (multi-sheet Google Sheets/Excel workbooks), `.csv`, and structured `.json` files directly in Tempo.
  - *Why*: Preserves Tempo's zero-cloud, offline-first Electron architecture with no OAuth consent setup, while directly importing the user's existing Google Sheets template and exporting back cleanly.
  - *Alternatives Considered*: Requiring Google Workspace OAuth; avoided to prevent external dependency and credential overhead for a local desktop app.

- **Idempotent Recurring Materialization**
  - *Chosen Approach*: Recurring rules track a deterministic `(ruleId, YYYY-MM)` marker and automatically materialize due entries when opening a new month (or on demand for upcoming months), rather than duplicating rows or treating recurring items as virtual-only ghosts.
  - *Why*: Users can edit or delete a specific month's realized occurrence (e.g., a bonus or adjusted bill) without breaking the recurring template.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:
```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Tempo Desktop & Web App Shell (Work Mode Tab 7: "Sheets")               │
├─────────────────────────────────────────────────────────────────────────┤
│  ┌───────────────────────┐   ┌───────────────────────────────────────┐  │
│  │ Finance Engine        │   │ Import / Export Adapters              │  │
│  │ - Auto Month Horizon  │◄──┤ - .xlsx / .csv (Google Sheets/Excel)  │  │
│  │ - Ledger Validation   │   │ - .json (Structured Template Schema)  │  │
│  │ - Monthly & Goal Rollup   │ - Bilingual PT/EN Header & Type Map   │  │
│  │ - Alert Evaluator     │   └───────────────────────────────────────┘  │
│  └──────────┬────────────┘                                              │
│             ▼                                                           │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ Sheets Workspace View                                             │  │
│  │ [Movements Grid] [Monthly Summary] [Goals & Accounts] [Charts]    │  │
│  └──────────┬────────────────────────────────────────────────────────┘  │
└─────────────┼───────────────────────────────────────────────────────────┘
              │ REST JSON (/api/sheets)
              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Local Express Server & Atomic Disk Persistence                          │
│ - Validation & Normalization Store ──► data/sheets-store.json           │
│ - Unified Backup Service           ──► Auto-Backup & Portable Bundles   │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **SheetConfiguration**: `startMonth` (`YYYY-MM`), `currency` (`EUR`), `extraFutureMonths` (user-controlled lookahead beyond current month), and `lowBalanceThresholdEur`.
  - **AccountLocation**: `id`, `name` (e.g., `MB Way`, `Cash`, plus user-added accounts), `initialBalanceEur`, `archived`, `order`.
  - **SavingsGoal**: `id`, `name` (`Free` system envelope + user-created goals), `initialBalanceEur`, `targetEur` (`null` or positive number), `isDefaultFree`, `archived`, `order`.
  - **FinanceMovement**: `id`, `date` (`YYYY-MM-DD`), `type` (`income` | `expense` | `transfer` | `reserve`), `description`, `amountEur` (positive number), `locationId`, `toLocationId`, `goalId`, `toGoalId`, `recurringRuleId`, `recurringMonth`.
  - **RecurringRule**: `id`, `active`, `dayOfMonth` (`1..28`), `type`, `description`, `amountEur`, `locationId`, `toLocationId`, `goalId`, `toGoalId`, `startMonth`, `endMonth`.
  - **Derived Outputs (never stale)**: Dynamic month list (`startMonth` → latest active/current month + lookahead), per-month `Income`, `Expenses`, `Net Flow`, per-account closing balances, per-goal closing balances, `Total`, `In Goals`, `Free`, `Balance Check`, per-row `Validation`, and proactive **Alerts** (`negative-account`, `negative-free`, `low-balance`, `goal-reached`, `reconciliation-mismatch`, `invalid-movements`).

- **Interactive Component & State Mapping**:
  - **Ledger Grid & Entry Modal**: Creating, inline-editing, or deleting a movement optimistically updates state and persists to `/api/sheets`, immediately recalculating monthly summaries, goal balances, charts, and alerts.
  - **Recurring Rules Manager**: Toggling, adding, or clicking `Apply Pending Months` materializes missing entries up to the active month idempotently and displays a toast summary.
  - **Dynamic Accounts & Goals Editor**: Adding, renaming, archiving, or editing initial balances and targets immediately re-indexes columns in Monthly Summary and Goals matrices; archived items with historical balances stay preserved safely.
  - **Google Sheets Import / Export Modal**: Parses `.xlsx`, `.csv`, or `.json` files in-memory, presents a reconciliation preview (`accounts`, `goals`, `new rows`, `skipped duplicates`), commits via `Merge` or `Replace`, and exports multi-tab `.xlsx`, `.csv`, or `.json`.
  - **Backup Integration**: Snapshot creation, restore (`Replace` / `Merge`), and portable full-bundle export automatically include `sheets-store.json` alongside calendar, writing, and music data.

- **Security & Data Integrity Safeguards**:
  - All spreadsheet imports strictly validate file size, numeric bounds, and schema fields, ignoring untrusted prototype keys and rejecting malformed dates or negative amounts.
  - CSV and Excel exports neutralize leading formula characters (`=`, `+`, `-`, `@`) on text fields like descriptions and names so exported files remain safe when opened in Google Sheets or Excel.
  - All local persistence uses queued atomic temp-file writes inside the configured application data directory, ensuring existing ledger records are never wiped on partial failure or empty fields.
