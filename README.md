# JR Online

JR Online is an internal Job Request Management System built with Next.js App Router.

The system is used to create, approve, assign, and track maintenance and engineering job requests.

---

## Features

* LDAP Login
* Local Admin Login (Development)
* Draft Management
* JR Submission Workflow
* Sequential Approval Workflow
* Assignment Management
* Technician Acceptance Workflow
* Team Member Management
* Attachment Upload
* Email Notification
* CMMS Integration
* PDF Preview

---

## Technology Stack

Frontend

* Next.js 16
* React
* TypeScript
* Tailwind CSS

Backend

* Next.js Route Handlers
* Node.js

Database

* Microsoft SQL Server
* Prisma ORM
* @prisma/adapter-mssql

Authentication

* LDAP
* JWT Cookie Session

Email

* Nodemailer SMTP

Storage

* Local Filesystem

---

## Project Structure

app/
components/
lib/
hooks/
services/
validators/
types/
uploads/

---

## Environment Variables

Create a .env file:

DB_SERVER=
DB_PORT=
DB_NAME=
DB_USER=
DB_PASSWORD=

LDAP_SERVER=
LDAP_DOMAIN=

JWT_SECRET=

SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=

---

## Install

npm install

---

## Development

npm run dev

For LAN access:

npm run dev -- -H 0.0.0.0 -p 3000

---

## Build

npm run build

---

## Type Check

npx tsc --noEmit

---

## Lint

npm run lint

---

## Documentation

Project rules:

* AGENTS.md

Project business context:

* CONTEXT.md

---

## Main Workflow

Create Request
→ Save Draft
→ Submit
→ Approval
→ Assignment
→ Technician
→ Closed

---

## User Roles

* Requester
* Approver
* Dispatcher
* Technician
* Admin

---

## Status System

10 Draft

20 Wait Approve

30 Wait Assign

40 Accepted

90 Closed

---

## Security Notes

* Do not expose LDAP credentials.
* Do not expose SMTP credentials.
* Do not expose JWT secrets.
* Attachment access must follow JR authorization rules.

---

## Maintainer

IT Business Solution Team
