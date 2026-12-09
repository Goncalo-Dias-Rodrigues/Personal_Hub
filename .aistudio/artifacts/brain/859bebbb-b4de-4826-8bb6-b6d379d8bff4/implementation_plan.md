# Tiny Experiments Workspace & Living Lab

Integrate Anne-Laure Le Cunff’s complete **Tiny Experiments** philosophy and toolkit into Tempo via a dedicated **Experiments** top-bar tab plus an always-accessible **Sidebar** companion—combining self-anthropology, PACT commitments, mindful energy alignment, reflection loops, Obsidian Markdown exports, a GitHub-style curiosity contribution grid, and an evolving anti-fragile Tiny City.

## User Review & Critical Decisions

> [!IMPORTANT] All placement, gamification, and cross-workspace integration choices confirmed during clarification are built into this plan.

- **Confirmed — Dual Placement (`Both`)**: Adds a dedicated **Experiments** workspace tab to Tempo’s top bar alongside an **Active Pacts & Quick Field Note** companion block inside the persistent left Sidebar.
- **Confirmed — Dual Gamification (`GitHub Grid + Evolving Tiny City`)**: Pairs a GitHub-style daily curiosity contribution grid with a custom-illustrated, evolving **Tiny City** whose districts grow as you gather data points—designed strictly without streak-shaming or decay when you pause or pivot.
- **Confirmed — Calendar, Tasks & Obsidian Integration**: Lets you schedule any Pact onto your Calendar as recurring or single time blocks, create linked Tasks, and export Field Notes, Pacts, and Plus-Minus-Next reviews as clean Obsidian-ready Markdown.

---

## 1. Overview & Core Concept

- **What It Does**: Replaces anxiety-driven linear goals with a complete scientific playground for personal growth implementing all four movements of *Tiny Experiments*:
  1. **PACT (Commit to Curiosity)**: Notice and unlearn limiting **Cognitive Scripts** (`Sequel`, `Crowd-Pleaser`, `Epic`), capture live **Field Notes**, and launch small input-based Pacts (*"I will [action] for [duration]"*) evaluated neutrally as yes/no data.
  2. **ACT (Mindful Productivity)**: Match work to **Kairos** flow/energy states instead of rigid **Chronos** clock pressure, and use the **Head / Heart / Hand Resistance Triple-Check** whenever procrastination appears.
  3. **REACT (Collaborate with Uncertainty)**: Close every week or Pact with **Plus / Minus / Next** (`+` / `-` / `→`) reflections and a deliberate **Growth Loop** decision (**Persist**, **Pause**, or **Pivot**).
  4. **IMPACT (Grow with the World)**: Turn completed experiments and observations into clean **Learn in Public** summaries and Markdown notes ready for Obsidian.
- **Target Audience & Context**: Built as your daily personal growth lab inside Tempo, seamlessly bridging curiosity experiments with real time-blocking and To-Do execution.
- **Key Value**: Every missed day or moment of resistance produces insight instead of guilt—and every curious observation visibly expands your Curiosity Grid and Tiny City.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Sidebar Quick Capture (Always Available in Calendar, Tasks, Music, etc.)**:
   - At a glance inside the left Sidebar, check off today’s active **Pacts** (`Done today` or `Log friction`) or capture a 1-line **Field Note** tagged with energy (`Fueled +`, `Neutral`, `Drained -`) without losing your place.
2. **Cognitive Scripts & Field Notes (Self-Anthropology)**:
   - Inside the **Experiments → Field Notes & Scripts** sub-view, log time-stamped observations capturing curiosity sparks, moods, and energy shifts, plus log limiting **Cognitive Scripts** (`Sequel`, `Crowd-Pleaser`, `Epic`) with a guided prompt that reframes each script into an open hypothesis and 1-click **Turn into Pact**.
3. **Launching & Running a PACT**:
   - Guided **Pact Builder** enforces `"I will [action] for [duration]"` (with Purposeful, Actionable, Continuous, Trackable checks, target cadence/repetitions, and preferred **Kairos** energy window).
   - Each active Pact card lets you mark today’s completion, click **Feeling Resistance?** to open the **Head / Heart / Hand** diagnostic modal (which suggests concrete adjustments like clarifying the step, shrinking the Pact, or rescheduling to a better Kairos hour), schedule blocks to your **Calendar**, or spawn linked **Tasks**.
   - When a Pact’s duration concludes, a **Growth Loop Review** prompts you to **Persist**, **Pause**, or **Pivot** cleanly.
4. **Plus-Minus-Next & Learn in Public**:
   - Structured 3-column **Plus (+) / Minus (-) / Next (→)** reflection studio for weekly check-ins or completed Pacts, where any `Next (→)` item can immediately pre-fill a new Pact.
   - **Learn in Public Exporter** formats selected Pacts, Field Notes, and Plus-Minus-Next reviews into clean Markdown (copy to clipboard, download `.md`, or save directly to a chosen Obsidian folder).
5. **Curiosity Heatmap & Evolving Tiny City**:
   - **GitHub-Style Curiosity Contribution Grid**: Shows 52 weeks (or responsive rolling months) of daily experimental activity—counting Pact reps, Field Notes, Resistance reframes, and Reflections equally so even "paused" or reflective days glow positively.
   - **Tiny City (Living Lab SVG Diorama)**: An interactive dark-mode architectural cityscape featuring four evolving districts tied directly to the book’s four pillars:
     - **Observatory District** (grows from Field Notes & Script unlearning)
     - **Workshop Quarter** (grows from Active & Completed Pacts)
     - **Kairos Conservatory** (grows from Energy Alignment & Resistance reframes)
     - **Public Agora & Archive** (grows from Plus-Minus-Next & Learn in Public shares)
     - Clicking any district reveals its current milestone, contributing habits, and unlocks next architectural details—with **zero decay or lost buildings** if you take breaks.

### Visual Identity & Theme

- **Aesthetic Direction**: Shares Tempo’s crisp dark-slate instrument aesthetic (`#090D16` canvas, `#0D1320` / `#111827` single-elevation surfaces, `1px` hairline borders `border-white/[0.08]`, `#3B82F6` primary action accent) enriched with restrained semantic tones for experimental states (`#10B981` emerald for curiosity activity & fueled energy, `#F59E0B` amber for Kairos insights, `#8B5CF6` soft violet for reflection & scripts).
- **Zero-Pill & Tabular Numerals Discipline**:
  - Top bar preserves a clean single-line layout: `Tempo — [Calendar | Tasks | Board | Sprints | Music | Experiments] — [New Pact]`.
  - All Pact durations, contribution counts, city district levels, and timestamps use `tabular-nums` (`font-mono-tabular`).
  - Metadata (script type, energy state, Kairos tag, growth loop status) renders as quiet unboxed text with `·` separators instead of pill badges or thick left borders.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Zero-Guilt Gamification (`Curiosity Grid + Anti-Fragile Tiny City`)**
  - *Chosen Approach*: Reward *all* forms of experimental engagement (logging a Field Note, reframing resistance, completing a Pact day, writing a Plus-Minus-Next review) without harsh "broken streak" resets or city decay.
  - *Why*: Anne-Laure Le Cunff explicitly critiques rigid streak perfectionism; rewarding curiosity and neutral data-gathering keeps you returning sustainably rather than quitting after a missed day.
  - *Alternatives Considered*: Traditional punitive habit streaks; rejected because they trigger the exact binary failure anxiety the book aims to dissolve.

- **Decision 2: Unified Local Persistence Alongside Calendar & Tasks**
  - *Chosen Approach*: Store Pacts, daily check-ins, Field Notes, Cognitive Scripts, Resistance logs, and Plus-Minus-Next reviews inside Tempo’s existing atomic local data store, while also exporting clean `.md` notes for Obsidian.
  - *Why*: Keeps Pact-to-Calendar scheduling, Pact-to-Task links, and local JSON backup/restore 100% unified and instantaneous.

- **Decision 3: Interactive Inline SVG City vs. Heavy 3D Canvas**
  - *Chosen Approach*: Craft a crisp, layered architectural SVG Tiny City diorama that reacts smoothly to state changes (`transform` / `opacity` transitions) and works reliably inside both web and Electron desktop builds.
  - *Why*: Zero WebGL overhead, sharp rendering at any DPI, and instant interactive inspection of each district.

---

## 4. Technical Architecture & Data Strategy

### System Architecture

```
┌──────────────────────────────────────────────────────────────────────┐
│ Top Bar: Tempo — Calendar | Tasks | Board | Sprints | Music | Exp.   │
└──────────────┬───────────────────────────────────────┬───────────────┘
               │                                       │
┌──────────────▼──────────────┐       ┌────────────────▼───────────────┐
│ Left Sidebar Companion      │       │ Experiments Workspace          │
│  ├─ Active Pacts Check-In   │       │  ├─ Tiny City + Curiosity Grid │
│  └─ Quick Field Note Input  │       │  ├─ Pacts & Growth Loops       │
└──────────────┬──────────────┘       │  ├─ Field Notes & Scripts      │
               │                      │  ├─ Resistance Triple-Check    │
               │                      │  └─ Plus-Minus-Next & Export   │
               └──────────┬───────────┴────────────────┬───────────────┘
                          │                            │
               ┌──────────▼──────────┐      ┌──────────▼───────────────┐
               │ Tempo Local Store   │      │ Calendar & Tasks Sync    │
               │  ├─ Pacts & Logs    │      │  ├─ Schedule Pact Block  │
               │  ├─ Field Notes     │      │  ├─ Create Linked Task   │
               │  ├─ Scripts & Loops │      │  └─ Markdown / Obsidian  │
               │  └─ Reflections     │      │     Export (.md)         │
               └─────────────────────┘      └──────────────────────────┘
```

### Data Model & Lifecycle

- **Pact (`ExperimentPact`)**: Title/formula (`"I will [action] for [duration]"`), action verb, duration label & target days, frequency (`daily` | `weekdays` | `custom`), **Kairos** energy mode (`deep` | `gentle` | `social`), optional Cognitive Script link, status (`active` | `paused` | `completed` | `pivoted`), Growth Loop decision, and daily check-in log (`done` | `skipped-data` with optional note).
- **Field Note (`FieldNote`)**: Timestamped observation (`date`, `time`), text, type (`curiosity` | `mood` | `energy` | `insight`), energy impact (`fueled` | `neutral` | `drained`), and optional link to an active Pact.
- **Cognitive Script (`CognitiveScript`)**: Script category (`sequel` | `crowd-pleaser` | `epic`), limiting belief text, curiosity reframe, and optional converted Pact ID.
- **Resistance Log (`ResistanceCheckIn`)**: Triggered on a Pact or Task capturing the **Head / Heart / Hand** signal, root friction note, and chosen tiny adjustment.
- **Plus-Minus-Next (`PlusMinusNextEntry`)**: Period or Pact reflection storing `plus[]`, `minus[]`, `next[]`, and a generated **Learn in Public** Markdown summary.
- **City & Grid Progression**: Computed deterministically from your real logs (zero fabricated scores): each check-in, observation, script reframe, resistance check-in, and reflection increments daily contribution intensity and evolves the four Tiny City districts across progressive tiers.

### Security Safeguards

- **Server-Side Input Validation & Bounded Payloads**: All Pacts, Field Notes, Scripts, Resistance check-ins, and Plus-Minus-Next entries are strictly validated and length-bounded on the server before saving via serialized atomic disk writes.
- **Confined Markdown Export Paths**: Any optional direct `.md` export to an Obsidian folder enforces filename sanitization and directory-boundary confinement so exports cannot write outside the configured vault folder.
- **Safe Text Rendering**: All user-authored reflections, field notes, and scripts render exclusively through React JSX text bindings with zero raw HTML injection.
