# Tempo Rhythm & Energy Planner

An intelligent, fully offline dashboard planner that reads your existing tasks and calendar load, asks for your daily mood and energy, and proposes a balanced multi-day task distribution—always in preview mode until you confirm. It complements Tempo's task system without adding any required fields or dependencies to your tasks.

## User Review & Critical Decisions

> [!IMPORTANT] Updated to explicitly guarantee **zero calendar overlaps**. It accounts for all existing single and recurring time blocks—both when computing daily energy capacity and when finding open time slots (with optional non-overlapping time-block creation in the preview).

- **Confirmed — Preview Before Applying**: Suggestions stay strictly in preview until you explicitly click **Apply Plan**. You can adjust any task's assigned day, lock/skip tasks, or clear the preview without touching your actual tasks or calendar.
- **Confirmed — Research-Backed Mood/Energy Model**: Built on a **Circumplex + Spoon Theory + Yerkes-Dodson** hybrid model, translating your daily mood and energy check-in into both *how much* you can take on (daily energy budget) and *which kind* of tasks fit best right now.
- **Confirmed — Instant Offline Scoring Engine**: Uses deterministic local scoring rules inside Tempo—zero network calls, instant recalculation when you shift your mood/energy, and plain-language reasons for every placement.
- **Confirmed — Selectable Planning Horizon**: Segmented toggle on the dashboard widget to distribute across **Today**, **3 days**, **7 days**, or **14 days**.
- **Updated — Conflict-Free Calendar Awareness**: Reads every existing calendar event (including recurring events) to compute exact **free gaps** inside each day's planning window. Two events are **never placed on top of each other**: tasks only receive open, non-overlapping slots with a short breathing buffer, and tasks already linked to a calendar event are protected from duplication.
- **Recommended Default — Future Days Baseline**: Future days in a 3/7/14-day preview assume a **steady baseline energy (65% capacity)** adjusted by each day's real open calendar gaps. You can tap any future day's bar to tweak its expected energy before applying.

---

## 1. Overview & Core Concept

- **What It Does**: Lives directly on the **Dashboard** (works in both *Working Mode* and *Hobby Mode*, filtering to the active mode's open tasks) as a calm, compact **Daily Vibe & Task Distributor**. You pick your current mood/energy on a simple 2-axis check-in, pick a horizon (Today / 3 / 7 / 14 days), and immediately see a recommended day-by-day schedule for your open tasks—ready to tweak and confirm in one click.
- **Research Model — Why Not Just "More Energy = More Tasks"?**
  Combining three established psychological frameworks solves both *quantity* and *fit*:
  1. **Russell's Circumplex Model of Affect** *(Valence × Arousal)*: Maps your vibe across two intuitive axes—**Mood / Valence** (strained/low → upbeat/open) and **Energy / Arousal** (low/tired → charged/alert)—producing four actionable quadrants:
     - **High Energy + Positive Mood *(Flow / Charged)*** → Broad cognitive bandwidth. Ideal for creative work, deep problem-solving, high-effort or ambiguous tasks, and tackling a fuller energy budget.
     - **High Energy + Tense Mood *(Wired / Pressured)*** → Stress narrows working memory (error-prone for open-ended creativity). Routes you toward **bounded, structured, concrete execution** and clearing checklists rather than fuzzy brainstorming.
     - **Low Energy + Positive Mood *(Calm / Steady)*** → Low friction, gentle focus. Great for steady drafting, reading, organizing, and moderate-effort focus work without overbooking.
     - **Low Energy + Low Mood *(Depleted / Rest)*** → Deficit protection zone. Caps today tightly to **low-load quick wins, admin maintenance, and urgent must-dos**, pushing heavy tasks to stronger upcoming days.
  2. **Spoon Theory *(Finite Daily Energy Budget)***: Every day gets a finite pool of energy units ("spoons", e.g. 4–14 depending on your energy check-in *minus* time already consumed by scheduled calendar events). Every task automatically receives an estimated spoon cost (1–5) inferred from duration, story points, subtasks, and priority.
  3. **Yerkes-Dodson Law *(Optimal Challenge Fit)***: Avoids both overwhelm (heavy tasks on depleted days) and wasted peak momentum (only tiny errands on Flow days) by scoring how closely each task's cognitive demand matches the day's affective state and remaining spoons.
- **Zero Task Dependency**: Your tasks never require energy tags, mood fields, or planner check-ins. If you never open the distributor, Tempo behaves 100% identically to before. You can still manage, schedule, complete, or ignore tasks freely.
- **Key Value**: Stops rigid to-do lists from collapsing on tired or anxious days while making the most of energized days—with transparent, one-click control and full undo.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Zero-State / Quick Check-In (10 seconds)**:
   - On the Dashboard, the **Rhythm Planner** sits cleanly as a single-elevation card (collapsed summary strip when not actively previewing, expandable inline—so it stays helpful without crowding Today's Calendar and Today's Tasks).
   - Pick **Energy / Arousal** (Low · Steady · High) and **Mood / Vibe** (Tense · Neutral · Upbeat)—either via quick preset buttons or an interactive compact 2×2 **Vibe Quadrant Grid** showing your active quadrant and calculated daily capacity (e.g., `6 / 10 spoons available · 2h booked on calendar`).
   - Select the planning horizon: **`Today`** | **`3d`** | **`7d`** | **`14d`**.
2. **Generate & Inspect Preview**:
   - Clicking **Suggest Plan** (or changing vibe/horizon once open) runs the local scoring engine instantaneously and displays a day-by-day preview strip inside the card:
     - Each day shows its date, capacity bar (filled vs. remaining spoons, plus booked calendar hours and remaining open window time), and its proposed tasks.
     - Each suggested task shows **clean unboxed metadata**: priority, estimated duration/spoons, current due date → suggested date (only highlighted when moving), the **conflict-free open time slot** found on that day (e.g., `14:15–15:00`), and a concise reason (e.g., *"Fits calm focus"*, *"Deferred · no open gap today"*, *"Kept · already on calendar"*).
     - Tasks that cannot comfortably fit within remaining spoons **or** have no non-overlapping open gap inside the selected horizon are grouped quietly in a **Leave Unscheduled / Later** tray rather than ever stacking on top of an existing event.
3. **Adjust Before Confirming**:
   - Move any task to another day via a compact inline day selector (which immediately re-verifies open calendar gaps on the target day and warns if that day has no non-overlapping slot left), or click **Skip** to keep a task untouched.
   - Optionally click a future day's energy level (`Low` / `Steady` / `High`) to test "what-if" scenarios (e.g., expecting a tired Thursday).
   - Optionally toggle **Include already-dated tasks** (off by default for future dates, on for overdue/undated/due-today overflow) so your intentional deadlines are respected unless you choose to rebalance them.
   - Optionally toggle **Also create calendar time-blocks** (off by default so tasks stay lightweight due-date updates, or turn on to book the exact verified non-overlapping slots directly on your calendar).
4. **Apply & Undo**:
   - Only when you click **Apply N Changes**, Tempo atomically updates the changed tasks' due dates (and, only if toggled on, creates non-overlapping linked calendar events after re-checking for conflicts server-side) and shows a toast with an **Undo** action that restores the exact previous due dates and removes any newly created events. Unchanged tasks are untouched.
   - Your daily mood/energy check-in is remembered for today so reloading Tempo keeps your latest check-in, and past check-ins are stored lightly in your local settings/store history (with zero telemetry).

### Visual Identity & Theme

- **Aesthetic Direction**: Calm, precision-instrument productivity—blending naturally into Tempo's existing dark pastel workspace without introducing a jarring new visual language.
- **Color Palette & Mood**: Uses Tempo's existing CSS custom properties (`--theme-canvas`, `--theme-surface-2`, `--theme-surface-3`, `--theme-surface-hover`, `--theme-accent`, `--theme-accent-secondary`, `--theme-accent-text`) so the planner automatically adapts to all 6 pastel dark themes (*Midnight Blue, Lavender Dusk, Sage Forest, Rose Plum, Peach Sand, Mist Teal*). Semantic accents are strictly restrained to data state and always paired with text labels:
  - Flow / Balanced load: Emerald (`emerald-400`) + label
  - Near capacity / Pressured: Amber (`amber-300`) + label
  - Overloaded / Depleted protection: Rose (`rose-400`) + label
- **Typography & Hierarchy**: Preserves Tempo's configured font system—`Plus Jakarta Sans` (`font-display`) for headings, `DM Sans` for body copy and reasons, and `JetBrains Mono` (`font-mono-tabular`) for all spoon budgets, day counts, durations, and dates.
- **Component Styling & Layout**:
  - Single-elevation flat card (`rounded-xl bg-[#0D1320] border border-white/[0.08]`) matching Today's Calendar and Today's Tasks—no nested bordered card sandwiches, no thick left accent borders (`border-l-4`), no decorative pulsing status dots.
  - Zero-pill metadata discipline: task details and reasons render as quiet inline text separated by `·` (e.g., `High · 45m · 3 spoons · Moved from Mon`).
  - Functional segmented controls (`Today` / `3d` / `7d` / `14d` and vibe selector buttons) are single-line (`whitespace-nowrap shrink-0`) with clear active backgrounds and WCAG AA contrast.

### Interactive Feedback & States

- **Empty State**: When there are no open tasks in the active mode, shows a calm message with a direct **Add Task** action instead of an empty grid.
- **All-Balanced State**: If existing task dates already match today's vibe and capacity, clearly confirms *"Your schedule already fits today's energy"* with zero unnecessary churn.
- **Smooth Motion**: Instant preview updates with compositor-only opacity/transform transitions ($\le 180\text{ms}$). Respects `prefers-reduced-motion`.
- **Error Recovery**: If saving batch updates fails, the preview remains intact in memory so nothing is lost, and a clear error toast lets the user retry.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Auto-Inference vs. Mandatory Task Fields**
  - *Chosen Approach*: Infer cognitive profile (*Deep/Creative*, *Structured Execution*, *Light/Admin*, *Quick Win*) and spoon cost (1–5) automatically from existing task attributes (`estimatedMinutes`, `storyPoints`, `priority`, `subtasks`, `category`, `labels`, `linkedPactId`, and lightweight keyword cues in title/description).
  - *Why*: Guarantees tasks remain 100% independent of this feature—zero migration friction, zero form clutter.
  - *Alternatives Considered*: Adding required energy/vibe dropdowns to every task (rejected because it slows capture and couples tasks to the planner).
- **Decision 2 — Conflict-Free Calendar Gaps + Optional Time-Block Creation**
  - *Chosen Approach*: Merge all existing single and recurring `CalendarEvent` intervals per day inside the active planning window (e.g., `09:00–19:00`, starting from the next rounded 15-minute mark for *Today*) to compute exact free gaps with a 10-minute breathing buffer. Updates only modify task `dueDate`s by default, and an optional **Also create calendar time-blocks** toggle books those verified non-overlapping slots directly on the calendar (with a server-side overlap guard before writing).
  - *Why*: Guarantees two events are never placed on top of each other—both during preview and when committing—while still keeping calendar time-blocks strictly opt-in.
  - *Alternatives Considered*: Ignoring existing event start/end times and only counting total hours (rejected because it risks suggesting times that collide with meetings). Unconditionally auto-creating calendar events (rejected because preview-first due-date control was chosen as the safe default).
- **Decision 3 — Batch Update Endpoint + Undo Snapshot**
  - *Chosen Approach*: Save daily check-in locally and apply confirmed distribution changes in a single atomic backend update so half-applied schedules never happen, paired with an instant Undo toast.
  - *Why*: Faster than issuing dozens of individual task requests and prevents partial state corruption if a save fails or is closed mid-way.
- **Decision 4 — Strict Mode Isolation (Working vs. Hobby)**
  - *Chosen Approach*: In *Working Mode*, distributes work tasks only; in *Hobby Mode*, distributes hobby tasks only—using the exact same engine with tailored friendly labels.
  - *Why*: Respects Tempo's core separation between Work and Hobby contexts while reusing 100% of the logic.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Tempo Dashboard (Frontend)                        │
│  ┌──────────────────────┐   ┌────────────────────────────────────────┐  │
│  │  Today's Calendar &  │   │       Rhythm Planner Widget            │  │
│  │  Today's Tasks       │   │  • 2×2 Circumplex Check-in + Spoons    │  │
│  │  (existing, intact)  │   │  • Horizon Toggle (1 / 3 / 7 / 14d)    │  │
│  └──────────────────────┘   │  • Preview Grid, Overrides & Reasons   │  │
│                             │  • Apply Plan / Skip / Undo Trigger    │  │
│                             └───────────────────┬────────────────────┘  │
└─────────────────────────────────────────────────┼───────────────────────┘
                                                  │ pure inputs (tasks,
                                                  │ events, check-in)
                                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│            Offline Rhythm Scheduling Engine (Pure Module)               │
│  1. Task Profiler      → infers Spoon Cost (1–5) & Cognitive Profile    │
│  2. Gap & Capacity Mgr → merges single/recurring events into free gaps  │
│  3. Fit Scorer         → Circumplex Quadrant + Yerkes-Dodson + Urgency  │
│  4. Slot Placer        → greedy placement into open gaps (zero overlap) │
│  5. Output             → non-mutating PlanPreview + Diff + Time Slots   │
└─────────────────────────────────────────────────┬───────────────────────┘
                                                  │ only on Apply /
                                                  │ check-in save
                                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                 CalendarContext Facade & Tasks Domain                   │
│  • batchApplyTaskDates(updates)  → single atomic PUT + Undo snapshot    │
│  • saveDailyCheckIn(checkIn)     → persists today's vibe/energy locally │
└─────────────────────────────────────────────────┬───────────────────────┘
                                                  │ HTTP /api/*
                                                  ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                Backend Modular Monolith (Local JSON)                    │
│  • Batch task-date endpoint (atomic write inside calendar.json queue)   │
│  • Optional daily energy check-in field in existing local store         │
│  • Zero breaking changes to backup/restore or existing API routes       │
└─────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Transient Preview State (in-memory only)**: Suggested day assignments, manual day overrides, skipped task IDs, future-day "what-if" energy overrides, and include-dated toggle. Nothing touches disk while exploring.
- **Optional Daily Check-In Record** *(stored as an optional dictionary keyed by `YYYY-MM-DD` in the existing local store—defaults to empty if absent)*:
  - `date`: `YYYY-MM-DD`
  - `energy`: `'low' | 'steady' | 'high'` (Arousal axis, also supports fine 1–5 slider internally or 3 crisp states)
  - `mood`: `'tense' | 'neutral' | 'upbeat'` (Valence axis)
  - `updatedAt`: ISO timestamp
- **Derived (Never Persisted) Task Profile**:
  - `spoonCost`: integer `1..5` (derived from `estimatedMinutes` / `storyPoints` / subtask count / priority fallback)
  - `profile`: `'deep-creative' | 'structured' | 'light-admin' | 'quick-win'` (derived from labels, linked pact `kairosMode` if present, duration, and title/description keywords)
  - `quadrant`: `'flow' | 'wired' | 'calm' | 'depleted'` (derived from daily energy + mood)
- **Scoring, Gap-Merging & Placement Logic**:
  1. Expand all existing `CalendarEvent`s (including recurring rules and excluded dates) across the selected horizon using Tempo's existing recurrence expander.
  2. For each day, merge any overlapping timed events into consolidated busy intervals inside the planning window (`09:00–19:00`, or from `ceil(now, 15m)` to `19:00` for Today; all-day events reduce the daily spoon budget without falsely blocking every hour unless the user lowers that day's energy).
  3. Extract exact **free intervals** (subtracting busy intervals + a 10-minute buffer between blocks) and compute the day's spoon budget (`baseSpoons` from energy/mood minus busy-hours load, capped by total free minutes).
  4. Protect anchored items: tasks already linked to a scheduled `CalendarEvent` keep their existing slot and are never duplicated. Tasks already due today/overdue stay prioritized first.
  5. Score each candidate `(task, day)` pair using weighted terms:
     - **Affective Quadrant Fit** (Flow → deep/creative; Wired → structured/concrete; Calm → steady/moderate; Depleted → quick-win/light-admin).
     - **Yerkes-Dodson Capacity Fit** (prefers filling 70–95% of a day's budget without exceeding it).
     - **Open-Gap Feasibility** (requires an actual contiguous free interval ≥ the task's estimated duration; otherwise that day is skipped so events never collide).
     - **Priority & Deadline Proximity** (urgent/high priority and approaching deadlines pull earlier).
     - **Pact & Sprint Synergy** (small boost when aligned with an active sprint or pact `kairosMode`).
  6. Assign greedily from highest urgency/constraint to lowest, carving each placed task's suggested `[startMinutes, endMinutes]` out of that day's free gaps (so two suggested tasks never overlap each other or any existing event either!). Any task with no valid gap or remaining spoons lands in **Unscheduled / Later**.
- **Server-Side Overlap Safety Check**: When **Also create calendar time-blocks** is enabled on Apply, the atomic batch endpoint re-expands that day's existing events before writing and skips/reports any slot that conflicts with a concurrently added event—guaranteeing zero double-bookings on disk.

### Interactive Component & State Mapping

- **Check-In Selector (`VibeQuadrantPicker`)**: Updates today's `(energy, mood)` → persists check-in via context → immediately recalculates preview without mutating tasks.
- **Horizon Segmented Control (`Today | 3d | 7d | 14d`)**: Updates horizon length → rebuilds day buckets and re-runs distribution.
- **Rebalance Toggle (`Include dated tasks`)**: Controls whether future-dated tasks are eligible to shift or remain locked in place.
- **Per-Day Energy Adjuster**: Lets users tap any future day header inside the preview to override its assumed baseline (`Low / Steady / High`) and watch tasks smoothly rebalance in real time.
- **Per-Task Preview Row**:
  - *Day dropdown*: Pins a manual override (`YYYY-MM-DD` or `Keep as-is`), immediately updating both days' spoon capacity bars.
  - *Skip toggle*: Excludes a task from the pending batch commit.
- **Apply Plan Button**: Shows exact count of tasks whose `dueDate` will actually change (e.g., `Apply 5 Changes`). Disabled when 0 changes are pending. Commits in one atomic batch request, closes/collapses preview cleanly, and triggers Tempo's standard Undo toast restoring previous `dueDate`s.
- **Reset / Close Preview**: Discards all unsaved overrides immediately without altering any task.

### Key Sequences & Integrations

- **No External Dependencies**: Zero new npm packages and zero external APIs—works identically in web dev mode and the packaged Electron `.exe`.
- **Backup Compatibility**: Because the optional `energyCheckIns` map lives inside the existing `calendar.json` store and is validated defensively, existing backups restore seamlessly and new backups preserve check-in history automatically.
- **Startup Performance Preserved**: The Rhythm Planner lives directly inside the already-mounted Dashboard using already-loaded tasks/events—adding zero extra startup requests and zero impact on the dynamic lazy-loading architecture we just implemented.
