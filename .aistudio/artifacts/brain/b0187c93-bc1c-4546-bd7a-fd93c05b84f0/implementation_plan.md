# Stacked Brand Mode Switcher for Tempo

Replaces the separate Work/Hobby pill in the top header with a compact, borderless stacked brand switcher on **Tempo** itself—displaying `Tempo` slightly raised over `Work · Hobby` with the selected mode highlighted—and fixes the header track sizing so controls never overlap behind the center workspace tabs.

## User Review & Critical Decisions

> [!IMPORTANT]
> All header brand-switcher interaction and visual choices have been confirmed from your answers and will be implemented directly upon approval:
> - **Click Behavior**: Clicking the stacked `Tempo` brand button toggles directly between Working Mode and Hobby Mode.
> - **Dual Sub-Label**: Both `Work` and `Hobby` appear side-by-side underneath `Tempo`, with the currently active mode visibly highlighted and the inactive mode dimmed.
> - **Visual Treatment**: Clean, borderless brand lockup with colored active-mode text and a crisp flip animation on click.

## 1. Overview & Core Concept

- **What It Solves**: Previously, placing a two-button `[Work | Hobby]` segmented switch beside `[Sidebar Toggle] + [Logo + Tempo]` made the left header zone wider than its grid track on medium viewports, causing the mode toggle to clip behind the center workspace tabs.
- **New Experience**: Moving mode switching directly into the **Tempo** wordmark eliminates the extra horizontal control, mirrors familiar two-tier app branding, and guarantees clean breathing room between the brand zone, workspace tabs, and primary action button.
- **Key Value**: One-click mode switching that feels cohesive with the top bar's 3D cube tab rotation while reclaiming ~140px of horizontal header space.

## 2. User Experience & Visual Design

### Header Layout & Spatial Math

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ [Sidebar]  [Logo] Tempo              [ Calendar  Tasks  Board  Dashboard ... ]  [+ CTA] [⚙] │
│                   Work · Hobby                                                           │
└──────────────────────────────────────────────────────────────────────────────────────────┘
  ▲ Intrinsic-width left zone          ▲ Centered scroll-safe tab track          ▲ Right zone
  (never shrinks behind center tabs)     (3D cube rotateX transition on switch)
```

- **Overlap Prevention**: Switching the header row layout from fixed `minmax(0,1fr)` outer tracks (which forced the left zone to collapse underneath the center tabs) to intrinsic outer zones with a flexible centered navigation track (`grid-cols-[auto_minmax(0,1fr)_auto]`) ensures the brand button, center tabs, and right utility buttons never collide at any window width.
- **Stacked Brand Lockup**:
  - **Left Icon**: `Tempo` logo mark anchored cleanly on the left.
  - **Top Line**: `Tempo` in bold display typography (`Plus Jakarta Sans`), slightly raised for visual hierarchy.
  - **Bottom Line**: `Work · Hobby` in compact 11px label typography directly underneath `Tempo`:
    - When in **Working Mode**: `Work` renders in bright active accent color with semi-bold weight, while `· Hobby` sits quietly muted beside it.
    - When in **Hobby Mode**: `Hobby` renders in the active Hobby theme accent color with semi-bold weight, while `Work ·` dims cleanly beside it.
- **Interactive Motion & Accessibility**:
  - Hovering subtly illuminates the stacked title and inactive mode cue; tooltip explains `"Switch to Hobby Mode"` / `"Switch to Working Mode"`.
  - Clicking triggers a crisp vertical flip animation (`rotateX` ~240ms, compositor-only) on the `Work · Hobby` sub-label in sync with the 3D cube tab bar rotation and active pastel theme transition.
  - `prefers-reduced-motion` reduces the flip/cube duration to instant transitions cleanly.
  - Because `Tempo` now switches modes directly, returning to **Dashboard** remains one click via the featured **Dashboard** tab (or pressing `H` / `0`).

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Intrinsic Outer Tracks Over Equal `1fr` Grid Columns**
  - *Chosen Approach*: Reserve natural space for the compact left brand zone and right CTA/Settings zone while allowing only the center tab group (`minmax(0, 1fr)`) to scroll horizontally if a viewport becomes unusually narrow.
  - *Why*: Equal `1fr` outer columns shrink below child width and silently layer left-side buttons underneath the center tabs.
  - *Alternatives Considered*: Keeping `1fr` columns and hiding text labels on medium screens; passed over because it still risked collisions on 1024px–1280px windows.
- **Decision 2: Showing Both `Work · Hobby` Inline with Active Contrast**
  - *Chosen Approach*: Keep both mode names visible in quiet borderless text underneath `Tempo` rather than showing only one word at a time.
  - *Why*: Users immediately understand both that Tempo has two modes and which mode is currently selected, without adding any pill boxes or extra width.
  - *Alternatives Considered*: Showing only `"Work"` or `"Hobby"` alone; passed over per your preference to see both with clear active indication.

## 4. Technical Architecture & State Mapping

```text
User clicks stacked Tempo Brand Button
   │
   ├──► Toggles appMode ('work' ◄──► 'hobby') in CalendarContext + persists to settings
   │       ├──► Applies per-mode Pastel Dark CSS theme variables
   │       └──► Ensures active workspaceMode is valid (falls back to Dashboard if needed)
   │
   └──► Fires synchronized top-bar transitions
           ├──► Brand sub-label ("Work · Hobby") flips & updates active accent styling
           └──► Center nav strip plays 3D cube enter-from-above rotation for new mode tabs
```

- **State & Persistence**: No backend or data-schema changes are needed; the button reads and toggles `appMode` (`'work' | 'hobby'`) through the existing `CalendarContext.setAppMode` action, which updates local cache, server settings, CSS theme variables, and tab validity together.
- **Responsive Mobile Behavior**: Even on narrow viewports (`< 640px`), the compact stacked `Tempo` + `Work · Hobby` lockup remains visible alongside the logo so mode switching stays reachable everywhere without overflowing.
