---
target: app/create-jr/page.tsx
total_score: 27
p0_count: 0
p1_count: 2
timestamp: 2026-06-09T02-38-03Z
slug: app-create-jr-page-tsx
---
#### Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Save/error feedback exists, but field-level validation and upload progress are not consistently tied to exact fields. |
| 2 | Match System / Real World | 3 | JR, requester, cost center, cost element, ranking, operation status match the domain well. Some mixed English/Thai labels still raise translation effort. |
| 3 | User Control and Freedom | 3 | Cancel/back paths and draft save exist. Multi-section form still makes it hard to know what changed before submit. |
| 4 | Consistency and Standards | 3 | Strong shared maroon/dark/white vocabulary. Field heights and button widths vary between dense inputs and action buttons. |
| 5 | Error Prevention | 3 | Confirm modals, max lengths, radio constraints, draft save, file-size guards are present. Missing inline required-field summary before submit. |
| 6 | Recognition Rather Than Recall | 3 | Lookups reduce recall. User still has to understand ranking, operation status, cost type, approver rule without much inline explanation. |
| 7 | Flexibility and Efficiency | 2 | Good lookup/search patterns, but no visible keyboard or bulk efficiency path for power users. |
| 8 | Aesthetic and Minimalist Design | 3 | Professional and dense. Two-column layout is efficient, but the first screen has many competing decisions. |
| 9 | Error Recovery | 2 | Save failed messages exist, but they are generic and not anchored to the field or failed backend step. |
| 10 | Help and Documentation | 2 | Some helper copy exists, but there is no compact contextual help for ranking/cost type/operation status. |
| **Total** | | **27/40** | **Acceptable, close to Good after focused polish** |

#### Anti-Patterns Verdict

**LLM assessment**: This does not immediately read as AI-generated. It feels like a real internal operations form with an established workflow and visual vocabulary. The main risk is not AI slop, it is operational density: many fields, lookups, radio groups, attachments, ranking, approvers, and status decisions compete on one screen.

**Deterministic scan**: `detect.mjs --json app/create-jr/page.tsx` returned `[]`. No deterministic slop or quality findings were reported for the Create JR source file.

**Visual overlays**: Browser overlay was not available in this session. No user-visible overlay was injected.

#### Overall Impression

Create JR is strong as an internal workflow page. It has the right enterprise tone, the JR number is prominent, lookups reduce manual typing, and dangerous actions are confirmed. The biggest opportunity is reducing cognitive load before submit: the page should make the next required action and missing fields unmistakable without making users hunt across both columns.

#### What's Working

1. The JR number treatment is strong and confidence-building. It tells users the numbering logic before submit.
2. The lookup-first approach for requester, machine, problem, cost center, cost element, and approver is correct for data quality.
3. File attachment handling is mature: drag/drop, multi-file, per-file size, total size, view, delete, and temp upload states exist.

#### Priority Issues

**[P1] First-screen cognitive load is high**
Why it matters: A requester must process JR number, requester, machine, problem, work type, ranking, approver, date, cost, details, operation status, attachments, and save/submit rules in one visual sweep. New or distracted users can miss required fields.
Fix: Add a compact required-fields checklist or section completion markers. Keep it non-invasive, such as small status chips beside each FieldGroup title.
Suggested command: `$impeccable layout /create-jr`

**[P1] Submit readiness is not visible until action time**
Why it matters: The user can click Save/Submit and only then learn the form is incomplete. For UAT, this often creates “system failed” reports even when validation works.
Fix: Show a “พร้อมส่ง / ยังขาดข้อมูล” summary near the action buttons. If disabled, button tooltip should name the missing field groups.
Suggested command: `$impeccable harden /create-jr`

**[P2] Some field sizing feels denser than the rest of the system**
Why it matters: Inputs at `h-8` with `text-xs` make the form compact, but older users may struggle, especially in budget/cost/detail sections.
Fix: Normalize core fields to 40px or 44px height where space allows. Keep only table-like controls compact.
Suggested command: `$impeccable typeset /create-jr`

**[P2] Generic Save failed messages may slow recovery**
Why it matters: `Save failed: please try again` does not tell the user whether the problem is file size, invalid draft data, DB timeout, missing field, or session expiry.
Fix: Map common error reasons to Thai actionable messages and place summary near actions plus field-level hint when possible.
Suggested command: `$impeccable clarify /create-jr`

**[P3] Mixed English/Thai labels are acceptable but uneven**
Why it matters: Some labels are English by domain convention, such as Cost Center and Operation status. Others like SAVE/SUBMIT may be fine, but mixed style can feel inconsistent.
Fix: Decide a rule: domain terms stay English, actions may be bilingual only where needed. Apply consistently.
Suggested command: `$impeccable clarify /create-jr`

#### Persona Red Flags

**Jordan (First-Timer)**: The first action is visible, but the form presents many choices immediately. Ranking and operation status may be unclear without domain knowledge. If an approver auto-fills, Jordan may not know whether they need to check it.

**Sam (Accessibility-Dependent User)**: Most controls are native inputs/buttons, which helps. Risks are small `text-xs` inputs, icon-only lookup buttons depending on aria/title implementation in child components, and color-heavy status meaning.

**Casey (Distracted Mobile User)**: The page uses a two-column desktop layout and dense sections. On smaller screens, the user may need significant scrolling and could lose context between work type, approver, details, and action buttons.

#### Minor Observations

- Attachment picker is one of the strongest components on the page.
- The JR logo/header area works, but the helper text next to JR number should stay one line when possible.
- Save and Submit confirmation modals protect users, but repeated confirmations can feel heavy if the user only saves frequently.
- The page likely benefits from section-level completion more than a full wizard.

#### Questions to Consider

- Should Create JR optimize for one-page speed, or should it guide first-time users more strongly with section completion states?
- Which fields are truly required before Save Draft, and which are required only before Submit?
- Should Ranking and Operation status have short inline help in Thai for UAT users?
