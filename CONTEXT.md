# CONTEXT.md

# JR Online System Context

## System Overview

JR Online is an internal Job Request Management System.

The system is used to create, approve, assign, and track maintenance or engineering work requests.

Primary objectives:

* Digitalize Job Request workflow
* Manage approval process
* Manage technician assignment
* Track work progress
* Integrate with CMMS
* Store attachments and related documents

---

# Technology Stack

Frontend

* Next.js 16 App Router
* TypeScript
* Tailwind CSS

Backend

* Next.js Route Handlers
* Node.js Runtime

Database

* Microsoft SQL Server
* Prisma ORM
* @prisma/adapter-mssql

Authentication

* LDAP Authentication
* Local Admin Fallback
* JWT Cookie Session

Email

* Nodemailer SMTP

Storage

* Local Filesystem
* uploads/

---

# Business Process

Main Flow

Create Request
→ Save Draft
→ Submit
→ Approval
→ Assignment
→ Technician Acceptance
→ Work Execution
→ Closed

---

# User Roles

## Requester

Can:

* Create JR
* Save Draft
* Submit JR
* Revise JR
* View Own JR

Cannot:

* Approve JR
* Assign JR

---

## Approver

Can:

* Approve JR
* Revise JR
* Reject JR

Rules:

* Approvers act sequentially.
* Approval moves to next approver.
* Revise returns JR to requester.
* Reject ends approval flow.

---

## Dispatcher

Can:

* Assign Approved JR
* Reassign Work

Cannot:

* Approve JR

---

## Technician

Can:

* Accept Assigned JR
* Reject Assigned JR
* Add Team Members
* Update Work Progress

---

## Admin

Can:

* Access all JRs
* Manage assignments
* Manage system settings

---

# Status System

Primary Status

10 = Draft

20 = Wait Approve

30 = Wait Assign

40 = Wait Accept / Accepted

90 = Closed

---

Sub Status

101 = Draft

110 = Saved Draft

201 = Wait Approve

230 = Rejected

301 = Wait Assign

401 = Wait Accept

410 = Accepted

999 = Closed From CMMS

---

# JR Numbering

JR Number format:

PLANT-YYYY-MM-DD-XXX

Example:

NKIE-2026-05-20-001

---

# Plant Codes

Current Supported Plants

* NKIE
* HK
* NK1
* NK2

Legacy Mapping

NE1 → NKIE

---

# Assignment Rules

One responsible technician per selected unit.

Current Units:

* PM
* UT
* ENG

Assignment occurs only after approval is completed.

---

# Technician Rules

Technician must accept assigned work before execution.

After accepting:

* Can add team members
* Can proceed with work execution

---

# Attachment Rules

Attachments belong to a JR.

Access control must be based on JR authorization.

Do not authorize based only on company code.

---

# CMMS Integration

Accepted JR records are synchronized to CMMS.

Synchronization occurs after technician acceptance.

---

## CMMS Callback

CMMS can notify JR Online when work is completed.

Payload:

{
"jr_req_no": "NKIE-2026-05-20-001",
"status": 999
}

Meaning:

Close JR

Update:

jr_status = CLOSED

jr_status_seq = 90

jr_status_seq_sup = 999

---

# Security Considerations

Never expose:

* LDAP credentials
* SMTP credentials
* JWT secrets
* Approval tokens

All secrets remain server-side.

---

# Existing Important Modules

Authentication

* app/api/login/route.ts
* lib/session.ts

JR Management

* lib/jr-request.ts
* lib/jr-draft.ts

Assignment

* lib/jr-assignment.ts

Email

* lib/jr-email.ts

Attachments

* lib/attachments.ts

UI Components

* components/assignment-panel.tsx
* components/technician-team-panel.tsx
* components/attachment-picker.tsx
* components/user-avatar.tsx

---

# Architecture Principles

Route Handlers

* Thin
* Validation First
* Authorization Second
* Business Logic Third

Business Logic

* Stored in lib/

Database Access

* Through Prisma

Client Components

* Must not directly access database

Authorization

* Must not be implemented only in UI

---

# Development Philosophy

Priorities:

1. Stability
2. Maintainability
3. Scalability
4. Readability
5. Performance

Always extend existing functionality before creating new implementations.
