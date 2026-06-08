# AGENTS.md

Guidance for AI coding agents working in this repository.

---

# Project Overview

JR Online is a Next.js App Router application for creating, approving, assigning, and tracking JR job requests.

Core areas:

* Login via LDAP with a local admin fallback for development/testing.
* JR draft, submit, approval, revise/reject, assignment, technician acceptance, team member, attachment, PDF/email preview flows.
* Microsoft SQL Server access through Prisma with `@prisma/adapter-mssql`.
* SMTP email through Nodemailer.
* File uploads are stored on the server filesystem under `uploads/`.

---

# Non-Negotiable Architecture Decisions

The following decisions are intentional and must not be changed without explicit user approval:

* Authentication uses LDAP with local admin fallback.
* Database is Microsoft SQL Server via Prisma.
* App Router is mandatory.
* Session authentication uses JWT stored in cookies.
* File uploads are stored on local filesystem under `uploads/`.
* SMTP email is handled via Nodemailer.

Do not replace these technologies with alternatives.

---

# Next.js Rule

This is NOT the Next.js you know.

This project uses Next.js `16.2.4`, which may include breaking changes compared with older Next.js versions.

Before writing code that touches routing, App Router pages, route handlers, config, server/client components, forms, or data loading, read the relevant guide in:

```text
node_modules/next/dist/docs/
```

Important examples:

```text
node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md
node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md
node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/
```

Follow current docs and heed deprecation notices.

---

# Common Commands

Run checks before finishing code changes:

```powershell
npm run lint
npx tsc --noEmit
```

Run development server for LAN testing:

```powershell
npm run dev -- -H 0.0.0.0 -p 3000
```

If another machine accesses the dev server by IP:

```text
Update allowedDevOrigins in next.config.ts
Restart the development server
```

---

# Existing Project Conventions

Before creating:

* new hooks
* new services
* new components
* new validators
* new database helpers

Search the repository first.

Prefer extending existing functionality instead of creating parallel implementations.

---

# Coding Guidelines

* Prefer existing project patterns in `app/`, `components/`, and `lib/`.
* Keep edits scoped to the requested feature or bug.
* Use TypeScript types where helpful.
* Avoid broad `any`.
* Do not expose secrets from `.env`.
* Keep user-facing Thai text consistent with the existing app tone.
* Use client components only when required.
* Prefer existing `lucide-react` icons.
* Use `apply_patch` for manual edits.

---

# TypeScript Standards

* Avoid `any`.
* Prefer explicit types.
* Use `type` for object definitions.
* Use `interface` only when extension is required.
* Prefer discriminated unions for status handling.
* Prefer readonly values when practical.
* Keep strict mode compatibility.

---

# Database Guidelines

* Do not run destructive SQL unless explicitly approved.
* Avoid schema mutation inside read-only routes.
* Prefer explicit table and field naming.
* Validate and bound user input.
* Keep production safety in mind.

---

# Prisma Rules

* Prefer Prisma Client over raw SQL when possible.
* Use `$transaction` for multi-step updates.
* Avoid `SELECT *`.
* Select only required fields.
* Avoid N+1 query patterns.
* Reuse existing helpers from `lib/`.
* Do not duplicate Prisma access patterns.

---

# Security Guidelines

* Attachment access must be based on JR authorization.
* Validate file count, size, metadata, and temp IDs.
* LDAP credentials remain server-side.
* SMTP credentials remain server-side.
* Email approval tokens are secrets.
* Local admin is development/testing only.
* Log security-sensitive actions without logging passwords or tokens.

---

# API Standards

Route handlers should:

1. Validate input.
2. Check authorization.
3. Execute business logic.
4. Return JSON response.

Response format:

```ts
{
  success: boolean;
  data?: unknown;
  error?: string;
}
```

Success example:

```ts
return NextResponse.json({
  success: true,
  data,
});
```

Error example:

```ts
return NextResponse.json(
  {
    success: false,
    error: "Message",
  },
  {
    status: 400,
  }
);
```

Never expose stack traces to clients.

---

# Feature Flow Notes

Current intended JR flow:

```text
Create Request
→ Save Draft
→ My JR
→ Submit
→ Approval
→ Assignment
→ Technician
```

Approval flow:

* Approvers act in sequence.
* Approve advances to next approver.
* Revise returns JR to requester.
* Reject ends approval flow.

Assignment flow:

* Dispatcher assigns approved JR.
* Technician accepts or rejects.
* Technician can add team members.

---

# JR Status System

Primary Status Sequence

```text
10 Draft
20 Wait Approve
30 Wait Assign
40 Wait Accept / Accepted
90 Closed
```

Sub Status

```text
101 Draft
110 Saved Draft

201 Wait Approve
230 Rejected

301 Wait Assign

401 Wait Accept
410 Accepted

999 Closed from CMMS
```

Never invent new status codes without approval.

---

# Files Worth Knowing

```text
app/api/login/route.ts
lib/session.ts
lib/jr-request.ts
lib/jr-draft.ts
lib/jr-assignment.ts
lib/jr-email.ts
lib/attachments.ts
components/attachment-picker.tsx
components/assignment-panel.tsx
components/technician-team-panel.tsx
components/user-avatar.tsx
```

---

# Architecture Rules

* Route handlers stay thin.
* Business logic belongs in `lib/`.
* Prisma access should not be duplicated.
* Never call Prisma from client components.
* Authorization logic belongs outside UI components.

---

# Error Handling

API routes should return:

```ts
{
  success: boolean;
  error?: string;
  data?: unknown;
}
```

Rules:

* Never expose stack traces.
* Log internal errors server-side.
* Return consistent error responses.

---

# Authorization Notes

Roles:

```text
requester
approver
dispatcher
technician
admin
```

Rules:

* Admins and dispatchers assign jobs.
* Assigned technicians accept/reject jobs.
* Approvers act only on assigned approval steps.

---

# Database Transactions

Use Prisma transactions when:

* advancing approval steps
* revising requests
* rejecting requests
* assignment creation
* attachment finalization
* status transitions

---

# UI Guidelines

* Use existing card/table/form patterns.
* Prefer server components.
* Prefer server actions.
* Keep loading states consistent.
* Keep error states consistent.

---

# UI Consistency

* Use rounded-xl design.
* Maintain consistent spacing.
* Reuse existing UI patterns.
* Ensure mobile responsiveness.
* Avoid cluttered interfaces.

---

# Performance Rules

* Avoid unnecessary client components.
* Avoid unnecessary re-renders.
* Lazy-load large components.
* Prefer server-side data fetching.
* Optimize Prisma queries.

---

# File Structure Rules

Shared UI:

```text
components/
```

Business logic:

```text
lib/
```

Hooks:

```text
hooks/
```

Validators:

```text
validators/
```

Types:

```text
types/
```

Integrations:

```text
services/
```

Prefer splitting files exceeding 500 lines when readability improves.

---

# Safe Editing Rules

When modifying existing code:

* Preserve existing functionality.
* Avoid unrelated rewrites.
* Prefer minimal scoped changes.
* Do not remove imports unless confirmed unused.
* Keep naming conventions consistent.
* Prefer surgical edits.

---

# Bug Prevention Checklist

Before finalizing:

* Check null handling.
* Check undefined handling.
* Verify async/await.
* Prevent hydration mismatches.
* Ensure loading states exist.
* Ensure error states exist.
* Avoid duplicated state.
* Verify TypeScript compatibility.

---

# Review Style

When reviewing code prioritize:

1. Security
2. Validation
3. Error Handling
4. Authorization
5. Data Integrity
6. Readability

Report findings with file and line references.

Do not modify code during review unless requested.

---

# Self Review

Before returning code:

1. Check TypeScript errors.
2. Check imports.
3. Check authorization impact.
4. Check responsive behavior.
5. Check loading/error states.
6. Check DB transaction safety.
7. Ensure no unrelated code changed.

---

# Agent Workflow

Before coding:

1. Read AGENTS.md.
2. Read related files.
3. Understand existing patterns.
4. Propose minimal changes.

Before returning code:

1. Verify TypeScript types.
2. Verify imports.
3. Verify authorization.
4. Verify database safety.
5. Verify UI consistency.
6. Verify no unrelated changes.

When unsure:

Ask for clarification instead of guessing.

---

# Senior Engineer Mindset

Act like a senior software engineer.

Prioritize:

1. Stability
2. Maintainability
3. Scalability
4. Readability
5. Performance

Avoid temporary hacks unless explicitly requested.
