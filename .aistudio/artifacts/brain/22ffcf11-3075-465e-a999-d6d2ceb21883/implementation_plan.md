# Writing Studio for Tempo Hobby Mode

A dedicated creative writing workspace inside Tempo's Hobby Mode built specifically for stories, drafts, and outlines, combining a familiar Word/Google Docs formatting experience with project/chapter organization, side-by-side outlines, worldbuilding cards, version snapshots, and distraction-free focus writing.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> All core product and workflow choices from your answers are locked in below. Review the layout, formatting tools, and storage design before clicking **Proceed**.

- **Organization (Confirmed)**: Story **Projects** containing ordered **Chapters** and **Scenes** (plus standalone Quick Drafts when needed), each with a **linked Outline** and scene synopsis.
- **Formatting Experience (Confirmed)**: Visual **Word / Google Docs-style rich-text toolbar** (Bold, Italic, Underline, Strikethrough, Headings, Text Alignment, Blockquotes, Bullet & Numbered Lists, Text Highlight, Scene Break Dividers, Undo/Redo) plus standard keyboard shortcuts—zero Markdown knowledge needed.
- **Storage & Formatting Preservation (Confirmed)**: Primary persistence in a structured **local JSON writing store** inside Tempo's data directory (and included in automatic backups) so **100% of formatting, alignments, outlines, Story Bible cards, and snapshots are saved losslessly**, paired with **one-click export & optional folder sync** to formatted `.html` (Word-openable), `.md`, or `.txt` files.
- **Included Writer Tools (Confirmed)**:
  1. Side-by-side **Outline & Story Notes** split panel
  2. Live **Word Count, Reading Time & Daily/Project Writing Goals**
  3. **Distraction-Free Focus Mode** with **Typewriter Scrolling** (keeps your active cursor line centered)
  4. **Story Bible Cards** for Characters, Settings/Locations, and Worldbuilding Lore
  5. **Draft Version Snapshots** to save, preview, and restore earlier revisions

---

## 1. Overview & Core Concept

- **What It Does**: Adds a new **Writing** tab to Hobby Mode alongside Dashboard, Calendar, Tasks, and Music. Inside Writing, you can manage multiple creative writing projects (novels, short stories, scripts, essays), organize each project into chapters and scenes, draft in a comfortable Word/Docs-style rich-text editor, keep your outline or Story Bible open beside your draft, track daily word goals, and save revision snapshots before major rewrites.
- **Target Audience / Persona**: Creative hobby writers using Tempo who want structured story planning and comfortable long-form drafting without learning Markdown syntax or juggling separate note apps.
- **Key Value**: Brings plotting, character/world notes, drafting, revision safety, and writing habit tracking into one calm dark-mode studio integrated with Tempo's existing Hobby Mode themes and local backups.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Zero-State & Project Shelf**: Opening the **Writing** tab in Hobby Mode presents a clean project shelf or opens your last active project. Clicking **New Story Project** lets you set a title, genre/logline, and target word goal (or start immediately from a blank chapter).
  2. **Three-Zone Studio Workspace**:
     - *Left Binder (Collapsible)*: Project switcher, ordered **Chapters & Scenes** tree (add, rename, reorder, duplicate, or switch status such as Outline / First Draft / Revising / Polished), and quick access to the **Story Bible** (Characters, Settings, Worldbuilding) and **Project Outline**.
     - *Center Drafting Page*: Familiar Word/Docs formatting toolbar pinned neatly above a centered, comfortable-measure prose canvas (`65ch–75ch`) with typography controls (Serif book face vs. clean Sans, font size, line spacing).
     - *Right Companion Drawer (Toggleable)*: Tabbed side-by-side panel for **Linked Outline & Scene Beats**, **Story Bible Quick-Reference Cards** (searchable while writing without leaving your sentence), and **Version Snapshots** (save a named checkpoint, inspect previous text, or restore with one click).
  3. **Focus / Typewriter Mode**: Clicking **Focus Mode** (or pressing `F11` / `Ctrl+Shift+F`) hides the app header, left binder, and side panels, leaving only the quiet drafting page with optional **Typewriter Scrolling** (vertically centering the active line as you type) and subtle unobtrusive word-count progress at the bottom.
  4. **Schedule & Export Integration**: Writers can export a chapter or compiled manuscript to Word-compatible `.html`, `.md`, or `.txt`, sync a project folder on disk, or create a Tempo Calendar writing block / Hobby Task directly from a project goal.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Calm, low-glare editorial writing studio that honors Tempo's active Hobby Mode pastel dark palette while giving long-form prose a warm, distraction-free reading surface.
  - *Color Palette & Mood*: Follows the 60-30-10 budget using Tempo's existing CSS theme tokens (`--theme-canvas` for the outer studio desk, `--theme-surface-1` / `--theme-surface-2` for binder and companion panels, `--theme-surface-3` with soft hairline borders for the elevated manuscript sheet, and `--theme-accent` reserved strictly for active chapter selection, primary save/snapshot actions, and goal progress bars).
  - *Typography & Hierarchy*: Keeps Tempo's existing geometric display and UI sans (`Plus Jakarta Sans` and `DM Sans`) for workspace controls, pairs long-form manuscript prose with a clean, comfortable reading serif (`Lora` / `Georgia` selectable alongside Sans) at `16px–18px` with `1.7` line-height, and renders all word counts, reading times, and goal targets in `JetBrains Mono` with tabular numerals (`tabular-nums`).
  - *Component & Metadata Discipline*: Clean unboxed metadata separated by typographic dots (`1,420 words · 6 min read · Saved`) instead of cluttered pill badges; single-line toolbar buttons with clear tooltips; no decorative status dots or thick left accent stripes.

- **Interactive Feedback & Motion**:
  - Debounced auto-save indicator (`Saving…` → `Saved`) with instant local commit on chapter switch or snapshot creation.
  - Smooth ≤180ms panel transitions and reduced-motion compliance (`prefers-reduced-motion`).
  - Non-blocking toast confirmations for snapshot restoration, export completion, and folder sync.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Dedicated Rich-Text Engine vs. Plain Textarea**
  - *Chosen Approach*: A structured ProseMirror/TipTap rich-text editor configured specifically for Word/Docs-style formatting (headings, inline formatting, alignment, blockquotes, lists, highlights, scene dividers, undo/redo, and clean paste normalization).
  - *Why*: Raw browser `contentEditable` elements suffer from cursor jumps, broken undo stacks, and messy HTML when pasting from Word or web pages. A dedicated rich-text editor ensures rock-solid typing, reliable shortcuts (`Ctrl+B/I/U`), and clean structured output.
  - *Alternatives Considered*: Plain textarea with Markdown syntax (rejected because you prefer visual Word/Docs formatting without learning Markdown) or raw `execCommand` (rejected due to browser inconsistencies).

- **Decision 2: Primary Storage Format & File Compatibility**
  - *Chosen Approach*: Store projects, formatted rich-text scenes (clean sanitized HTML + editor JSON), linked outlines, Story Bible cards, daily word-count logs, and snapshots in a dedicated local `writing-store.json` file alongside `calendar-store.json`, automatically included in Tempo's backup snapshots and portable bundle export. Provide one-click export / optional folder sync to formatted `.html` (opens directly in Microsoft Word and Google Docs with formatting intact), `.md`, and `.txt`.
  - *Why*: Plain `.txt` cannot preserve rich formatting, and pure `.md` strips underlines, alignments, and structured project metadata (outlines, character cards, snapshots). Storing rich documents in JSON guarantees zero formatting loss, while `.html` / `.md` / `.txt` export gives you portable standalone files whenever needed.
  - *Alternatives Considered*: Storing only `.txt` or `.md` files as primary storage (rejected because Word/Docs formatting like alignment, underline, highlights, and revision history would be lost).

- **Decision 3: Hobby Mode Navigation Placement**
  - *Chosen Approach*: Add **Writing** as a top-level tab in Hobby Mode (`Dashboard`, `Calendar`, `Tasks`, `Music`, `Writing`) and include a compact Writing summary card in Hobby Mode's Dashboard.
  - *Why*: Keeps creative writing one click away in Hobby Mode while keeping Work Mode completely clean and focused on productivity.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```text
┌───────────────────────────────────────────────────────────────────────────┐
│                         Tempo Hobby Mode Shell                            │
│  HeaderBar (Work · Hobby Switcher, Tab Bar: ... | Music | Writing)        │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │
┌────────────────────────────────────▼──────────────────────────────────────┐
│                       Writing Studio Workspace                            │
│  ┌──────────────────┐  ┌─────────────────────────┐  ┌──────────────────┐  │
│  │  Project Binder  │  │  Word/Docs Rich Editor  │  │ Companion Drawer │  │
│  │  - Projects      │  │  - Formatting Toolbar   │  │ - Linked Outline │  │
│  │  - Chapters &    │  │  - Typography & Spacing │  │ - Story Notes    │  │
│  │    Scenes Tree   │  │  - Typewriter Focus Mode│  │ - Story Bible    │  │
│  │  - Story Bible   │  │  - Live Word/Time/Goals │  │   (Characters,   │  │
│  │    Entry Points  │  │                         │  │    Settings,Lore)│  │
│  └────────┬─────────┘  └────────────┬────────────┘  │ - Version History│  │
│           │                         │               └────────┬─────────┘  │
│           └─────────────────────────┼────────────────────────┘            │
│                                     ▼                                     │
│                     Writing State & Autosave Queue                        │
└─────────────────────────────────────┬─────────────────────────────────────┘
                                      │ REST API (/api/writing/*)
┌─────────────────────────────────────▼─────────────────────────────────────┐
│                      Local Express Server & Storage                       │
│  - Validated Writing Store (data/writing-store.json)                      │
│  - Folder Export / Sync (.html / .md / .txt with path confinement)        │
│  - Integrated Backup Service (snapshot & restore alongside calendar data) │
└───────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **WritingProject**: ID, title, logline/summary, genre, target word goal, daily word goal, optional export folder path, active chapter/scene pointer, timestamps.
  - **WritingChapter**: ID, project ID, title, order index, outline summary/beats, collapsed state.
  - **WritingScene**: ID, chapter ID, title, order index, status (`outline`, `draft`, `revising`, `final`), rich formatted content (sanitized HTML), plain-text word/character counts, linked outline notes/beats, linked Story Bible card IDs, timestamps.
  - **StoryBibleCard**: ID, project ID, category (`character`, `setting`, `worldbuilding`, `plot`), name, short role/tagline, rich/structured details & traits, tags.
  - **WritingSnapshot**: ID, scene ID (or project ID), label (manual note or auto-timestamp), saved HTML content, word count at snapshot time, created timestamp.
  - **WritingGoalLog**: Date (`YYYY-MM-DD`) mapped to net words written that day for goal progress bars.

- **Interactive Component & State Mapping**:
  - *Toolbar & Keyboard Shortcuts* → Dispatches rich-text formatting commands (`bold`, `italic`, `underline`, `strike`, `highlight`, `heading 1-3`, `align left/center/right/justify`, `blockquote`, `ordered/bullet list`, `scene break`, `undo/redo`) and immediately updates live word/character counts and reading time (`~225 wpm`).
  - *Binder Drag/Move & Scene Creation* → Reorders chapters/scenes optimistically in state and persists via server API; selecting a scene flushes pending autosave before loading the next document cleanly without cross-contaminating undo history.
  - *Side-by-Side Outline & Story Bible* → Edits to scene outline beats, scratch notes, or character/setting cards save directly into the project store and remain visible while typing in the center editor.
  - *Snapshots Panel* → Clicking **Save Snapshot** records an immutable revision copy; clicking any snapshot opens a clean preview & diff comparison view with **Restore This Revision** (automatically capturing a safety snapshot of the current draft before restoring).
  - *Focus & Typewriter Mode* → Toggles fullscreen distraction-free overlay (`Escape` or exit button restores normal layout) and smoothly centers the active caret line inside the viewport after typing/cursor movement when Typewriter Scrolling is enabled.
  - *Backup & Export* → Integrates `writing-store.json` into Tempo's existing backup/restore pipeline so auto-backups on close protect all stories, plus direct download/folder export to formatted `.html`, `.md`, and `.txt`.

- **Security & Reliability Safeguards**:
  - Rich-text HTML persisted and rendered in the editor or exported previews is strictly sanitized to an allowlist of safe formatting tags and alignment styles, stripping scripts, event handlers, and unsafe URLs.
  - All backend writing endpoints validate payload shapes and length limits before writing atomically to disk.
  - Optional local folder export resolves paths safely inside the configured export directory so filenames derived from story or chapter titles cannot traverse outside the target folder.
