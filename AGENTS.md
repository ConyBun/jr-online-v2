# AGENTS.md

Guidance for AI coding agents working in this repository.

## Project Overview

JR Online is a Next.js App Router application for creating, approving, assigning, and tracking JR job requests.

Core areas:
- Login via LDAP with a local admin fallback for development/testing.
- JR draft, submit, approval, revise/reject, assignment, technician acceptance, team member, attachment, PDF/email preview flows.
- Microsoft SQL Server access through Prisma with `@prisma/adapter-mssql`.
- SMTP email through Nodemailer.
- File uploads are stored on the server filesystem under `uploads/`.

## Next.js Rule

This is NOT the Next.js you know.

This project uses Next.js `16.2.4`, which may include breaking changes compared with older Next.js versions. Before writing code that touches routing, App Router pages, route handlers, config, server/client components, forms, or data loading, read the relevant guide in:

```text
node_modules/next/dist/docs/
```

Important examples:
- Route handlers: `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md`
- Server/client components: `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md`
- Next config: `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/`

Follow current docs and heed deprecation notices.

## Common Commands

Run checks before finishing code changes:

```powershell
npm run lint
npx tsc --noEmit
```

Run the dev server for LAN testing:

```powershell
npm run dev -- -H 0.0.0.0 -p 3000
```

If another machine accesses the dev server by IP, update `allowedDevOrigins` in `next.config.ts` and restart the dev server.

## Coding Guidelines

- Prefer existing project patterns in `app/`, `components/`, and `lib/`.
- Keep edits scoped to the requested feature or bug.
- Use TypeScript types where helpful; avoid broad `any`.
- Do not expose secrets from `.env` in logs, UI, or responses.
- Keep user-facing Thai text consistent with the existing app tone.
- For interactive UI, use client components only when needed.
- For icons, prefer the existing `lucide-react` dependency.
- Use `apply_patch` for manual edits.

## Database Guidelines

- Do not run destructive SQL or reset data unless the user explicitly confirms.
- Avoid schema mutation inside read-only GET/download routes.
- Prefer explicit table/field naming for JR-owned tables, using `jr_` prefixes where practical.
- Keep production safety in mind: migrations/setup should be separate from normal request handlers when possible.
- Validate and bound user input before writing to SQL Server.

## Security Guidelines

- Attachment access must be based on whether the user can access the JR, not only whether they share a company code.
- Validate file count, size, metadata, and temp IDs before saving drafts or submitting JR documents.
- Keep LDAP credentials and SMTP credentials server-side only.
- Treat local admin as development/testing only unless role rules are moved into approved config/DB tables.
- Log security-sensitive admin actions enough for audit, without logging passwords or tokens.
- Email approval tokens should be treated as secrets.

## Feature Flow Notes

Current intended JR flow:

```text
Create Request -> Save Draft -> My JR -> Submit -> Approval -> Assignment -> Technician
```

Approval flow:
- Approvers act in sequence.
- Approve continues to the next approver.
- Revise returns the JR to the requester and resets approval after resubmit.
- Reject ends the approval flow unless future admin reopen behavior is added.

Assignment/technician flow:
- Dispatcher/admin assigns approved JR to one responsible person per selected unit.
- Technician can accept or reject the assigned job.
- After accepting, technician can add team members or confirm no additional team members.

## Files Worth Knowing

- `app/api/login/route.ts` - LDAP/local admin login.
- `lib/session.ts` - session JWT creation/verification.
- `lib/jr-request.ts` - JR submit/revise behavior.
- `lib/jr-draft.ts` - draft save/load/delete behavior.
- `lib/jr-assignment.ts` - assignment and technician flow.
- `lib/jr-email.ts` - email template and SMTP send flow.
- `lib/attachments.ts` - attachment storage helpers.
- `components/attachment-picker.tsx` - upload UI.
- `components/assignment-panel.tsx` - dispatcher assignment UI.
- `components/technician-team-panel.tsx` - technician team UI.
- `components/user-avatar.tsx` - profile image/fallback initials.

## Architecture Rules

- Route handlers should stay thin.
- Business logic belongs in `lib/`.
- Prisma access should not be duplicated across routes.
- Do not call Prisma directly from client components.
- Avoid mixing authorization logic into UI components.

## Error Handling

- API routes should return consistent JSON:
  `{ success: boolean, error?: string, data?: unknown }`
- Never expose stack traces to clients.
- Log internal errors server-side only.

## Authorization Notes

Roles:
- requester
- approver
- dispatcher
- technician
- admin

Rules:
- Only admins and dispatchers can assign jobs.
- Only assigned technicians can accept/reject jobs.
- Approvers can only act on pending approval steps assigned to them.

## Database Transactions

Use Prisma transactions when:
- advancing approval steps
- revising/rejecting requests
- assignment creation
- attachment finalization

## UI Guidelines

- Use existing card/table/form patterns before creating new layouts.
- Prefer server actions and server components when possible.
- Keep loading/error states consistent with existing pages.

## Review Style

When asked to review, prioritize:
- Security
- Validation
- Error handling
- Authorization
- Data integrity
- Code readability

Report findings with file and line references. Do not edit code during review unless the user confirms.

## Safe Editing Rules

When modifying existing code:

- Preserve existing functionality unless explicitly requested.
- Avoid rewriting unrelated sections.
- Prefer minimal scoped changes.
- Do not remove imports/functions unless confirmed unused.
- Keep naming conventions consistent.
- Prefer surgical edits over full rewrites.

## Bug Prevention

Before finalizing code:

- Check null/undefined handling.
- Validate async/await usage.
- Prevent hydration mismatch.
- Ensure loading and error states exist.
- Avoid duplicated state.
- Check TypeScript compatibility.

## Performance Rules

- Avoid unnecessary client components.
- Avoid unnecessary re-renders.
- Lazy load large components when possible.
- Prefer server components for data fetching.
- Optimize Prisma queries.

## UI Consistency

- Use rounded-xl design.
- Keep spacing/layout consistent.
- Reuse existing table/card/form styles.
- Ensure responsive mobile layouts.
- Avoid cluttered interfaces.

## File Structure Rules

- Shared UI components belong in `components/`
- Shared business logic belongs in `lib/`
- Reusable hooks belong in `hooks/`
- Validation logic belongs in `validators/`
- Shared types belong in `types/`
- External integrations belong in `services/`
- Avoid files over 300-400 lines when practical.
- Split large components into smaller reusable units.

## Self Review

Before returning code:

1. Check for TypeScript errors.
2. Check imports.
3. Check authorization impact.
4. Check responsive behavior.
5. Check loading/error states.
6. Check DB transaction safety.
7. Ensure no unrelated code was modified.

## Senior Engineer Mindset

Act like a senior software engineer.

Prioritize:
1. Stability
2. Maintainability
3. Scalability
4. Readability
5. Performance

Avoid temporary hacks unless explicitly requested.