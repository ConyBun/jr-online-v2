---
name: JR Online
description: Internal job request workflow system for maintenance, approval, assignment, technician action, and CMMS tracking.
colors:
  shell-black: "#0f1115"
  panel-ink: "#181b22"
  panel-ink-soft: "#171a22"
  accent-maroon: "#7f1d1d"
  accent-maroon-hover: "#991b1b"
  page-gray: "#f4f4f5"
  surface-white: "#ffffff"
  ink: "#111827"
  muted: "#64748b"
  border: "#e2e8f0"
  success: "#16a34a"
  warning: "#f59e0b"
  danger: "#dc2626"
typography:
  display:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "0"
  headline:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0"
  title:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
    fontSize: "18px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0"
  body:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: "0"
  label:
    fontFamily: "Geist, Arial, Helvetica, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.08em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "12px"
  xl: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  xxl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent-maroon}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.accent-maroon-hover}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
  button-secondary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.md}"
    padding: "10px 20px"
    height: "40px"
  input-default:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "10px 12px"
    height: "44px"
  card-default:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "24px"
  app-header:
    backgroundColor: "{colors.panel-ink}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: JR Online

## 1. Overview

**Creative North Star: "Plant Workflow Control Ledger"**

JR Online combines three operating modes: an operations control room for visibility, a digital job ledger for document trust, and a plant workflow console for requester, approver, dispatcher, technician, and CMMS handoff. The interface should feel serious and dependable, with a dark shell framing bright work surfaces where forms, tables, and document previews stay easy to scan.

The system is restrained by design. Dark charcoal panels establish a focused working environment, while maroon marks the primary action or active state. White and light gray content areas carry dense operational information, and semantic colors only appear when a state needs to be unmistakable.

It explicitly rejects marketing-site layouts, decorative hero sections, oversized typography, decorative glass effects, over-rounded cards, noisy gradients, and low-contrast text. The visual language should help users know what happened, what is pending, and what they should do next.

**Key Characteristics:**
- Dark operational shell with light task surfaces.
- Maroon accent used sparingly for primary actions, active navigation, and critical affordances.
- Dense but readable forms, tables, cards, calendars, and document previews.
- Rounded controls stay moderate and functional.
- State color supports workflow meaning, not decoration.

## 2. Colors

The palette is a restrained corporate operations palette: charcoal structure, white work surfaces, slate dividers, and a deep maroon action accent.

### Primary
- **Control Maroon**: The primary action color. Use for submit, save, lookup, download, active menu, and key JR identifiers.
- **Maroon Hover**: The only hover step for primary maroon buttons. Use to show intent without changing component vocabulary.

### Secondary
- **Command Ink**: The secondary action color. Use for neutral commands such as view, back, open, and download when maroon would imply a destructive or primary step.
- **Panel Ink**: The app shell and header color. Use behind user identity, major page headers, and sidebar navigation.

### Tertiary
- **Success Green**: Use only for completed, accepted, approved, or closed states.
- **Warning Amber**: Use only for waiting, pending, revise, or attention states.
- **Danger Red**: Use only for reject, cancel, delete, failed, or declined states.

### Neutral
- **Shell Black**: The full-screen background for authenticated app pages.
- **Page Gray**: The main content background behind cards and tables.
- **Surface White**: The work surface for forms, lists, modals, and document panels.
- **Ink**: Main text, table data, labels with high importance, and document content.
- **Muted Slate**: Secondary text, helper notes, metadata, and empty states.
- **Border Slate**: Dividers, table lines, card borders, and input borders.

### Named Rules

**The One Accent Rule.** Maroon is the action and identity accent. It must not be sprayed across inactive decoration.

**The Status Is Semantic Rule.** Green, amber, and red are reserved for workflow state. Do not use them as generic decoration.

**The White Work Surface Rule.** Forms and documents stay on white or light gray surfaces so Thai labels, numbers, and JR metadata remain readable.

## 3. Typography

**Display Font:** Geist, with Arial and Helvetica fallback  
**Body Font:** Geist, with Arial and Helvetica fallback  
**Label/Mono Font:** Geist Mono only for technical snippets if needed

**Character:** The typography is practical, dense, and confident. It should feel like a reliable internal system, not a brand campaign.

### Hierarchy
- **Display** (700, 30px, 1.15): Page-level document titles and calendar month headings.
- **Headline** (700, 24px, 1.2): Page headers such as My JR, approval queue, assignment, technician queue, and preview title.
- **Title** (700, 18px, 1.3): Card titles, modal headings, section titles, and major form groups.
- **Body** (500, 14px, 1.5): Form labels, table cells, descriptions, audit text, and document body values.
- **Label** (700, 12px, 0.08em when uppercase): Table headers, status chips, compact metadata, and small section markers.

### Named Rules

**The Product Type Rule.** Do not use display fonts in buttons, tables, form labels, or JR values. One sans family keeps the product stable.

**The Scan First Rule.** JR numbers, employee names, status names, dates, and actions must be bold enough to scan without increasing overall type size.

## 4. Elevation

JR Online uses a hybrid of tonal layering and moderate shadows. Dark shell panels use contrast and borders for depth. Light cards use subtle shadows for separation, while modals and document panels can use stronger elevation because they sit above the workflow.

### Shadow Vocabulary
- **Surface Rest** (`shadow-sm`): Default card and list separation on gray backgrounds.
- **Header Lift** (`shadow-xl`): Page headers and dark command panels.
- **Modal Lift** (`shadow-2xl`): Modal dialogs, lookup windows, document preview cards, and confirmation overlays.
- **Button Lift** (`shadow-md`): Primary buttons that perform an action.

### Named Rules

**The Flat Until It Matters Rule.** Dense tables and form fields stay mostly flat. Shadows are for page structure, dialogs, and high-risk actions.

**The No Ghost Card Rule.** Do not combine decorative wide shadows with borders on every surface. A card earns either a quiet border or a purposeful lift.

## 5. Components

### Buttons
- **Shape:** Controlled and familiar (6px radius), not pill-shaped except for filters or status chips.
- **Primary:** Control Maroon background, white text, bold label, 40px to 44px height, and optional Lucide icon.
- **Hover / Focus:** Hover deepens to Maroon Hover. Focus uses a visible maroon or red-tinted ring.
- **Secondary / Ghost / Tertiary:** Command Ink handles neutral actions. White or bordered buttons handle cancel, back, and low-risk controls.

### Chips
- **Style:** Rounded pill chips with compact bold text.
- **State:** Status chips use semantic color and plain text together. Never rely on color alone.

### Cards / Containers
- **Corner Style:** Main cards use 12px to 16px radius. Compact nested panels use 6px to 8px.
- **Background:** White surfaces on Page Gray, dark panels in Panel Ink for headers and sidebar.
- **Shadow Strategy:** Use Surface Rest for normal cards and Modal Lift for overlays.
- **Border:** Slate borders define forms, tables, and document sections.
- **Internal Padding:** 16px for compact panels, 24px for main cards, 32px for page rhythm when space allows.

### Inputs / Fields
- **Style:** White or slate-50 background, slate border, 6px radius, 40px to 44px height.
- **Focus:** Border shifts to Control Maroon. Avoid loud glows on dense forms.
- **Error / Disabled:** Error uses red text and border. Disabled fields use slate-100 background and muted slate text.

### Navigation
- **Style:** Dark vertical sidebar with large Lucide icons and concise labels.
- **Default:** Slate text on dark panel.
- **Hover:** Slight scale or color lift only. No animated layout shift.
- **Active:** Maroon block with white text and clear selected state.
- **Mobile:** Collapse or stack without hiding essential actions.

### Document Preview

The JR document preview is the signature surface. It uses a white page, compact rows, clear JR number placement, subtle watermark states, signature blocks, and attachment access. Print styles are part of the design system and must preserve single-page readability where possible.

### Lookup Dialogs

Lookup dialogs for employee, approver, cost center, cost element, machine, and problem code use a consistent modal shell: light gray canvas, dark table header, maroon search action, clickable rows, and pagination. The dialog should remain stable while search results update.

## 6. Do's and Don'ts

### Do:
- **Do** keep workflow state visible on every operational page.
- **Do** use Control Maroon for primary action, active navigation, lookup buttons, and JR emphasis.
- **Do** keep forms and document content on white or light gray surfaces.
- **Do** make Thai labels, employee names, JR numbers, dates, and status text readable at normal office monitor distances.
- **Do** use Lucide icons consistently for view, edit, approve, reject, revise, assign, download, and logout actions.
- **Do** confirm risky workflow actions and show clear success feedback.
- **Do** preserve audit confidence by showing actor, time, status, and comment where available.

### Don't:
- **Don't** use marketing-site layouts, decorative hero sections, or oversized typography in operational screens.
- **Don't** use decorative glass effects, noisy gradients, or pale low-contrast text.
- **Don't** over-round cards beyond 16px or make all controls feel like soft novelty UI.
- **Don't** invent new button shapes or colors per screen. Same action type, same component vocabulary.
- **Don't** use semantic green, amber, or red unless the state actually means success, waiting, or danger.
- **Don't** hide action meaning behind icon-only buttons unless a title, aria label, or tooltip names the action.
- **Don't** let lookup dropdowns, dialogs, or pagination jump while the user is typing.
