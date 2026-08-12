# JR Online

JR Online is an internal Job Request Management System built with Next.js App Router.

The system is used to create, approve, assign, and track maintenance and engineering job requests.

---
## run build

*// "start": "node .next/standalone/server.js" เป็นการรันแบบ เอาเฉพาะ code และใน next.config.ts 
ต้องมี const nextConfig: NextConfig = { output: "standalone",
*"start": "next start -p 3099" เป็นการรันแบบเอาหมดไฟล์ และใน next.config.ts 
const nextConfig: NextConfig = { ไม่มี output: "standalone",

## Features

* LDAP Login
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

# Optional but recommended for production/standalone deployments.
# Must point to the persistent uploads folder that the Node.js service can write to.
JR_UPLOAD_ROOT=D:\JR_Online\jronline\uploads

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

## Pending CMMS Discussion

พบว่าเมื่อ CMMS ส่งสถานะปิดงานกลับมาให้ JR Online ผ่าน `jronline/apicmms/status-sync`
ระบบ JR Online จะ update `dbo.jr_req` เป็น `CLOSED / 90 / 999` แล้ว

แต่ฝั่ง CMMS table ใช้ฐานจาก `CMMS_DB_NAME` (default `Dev_CMMS2025`) เช่น `Dev_CMMS2025.dbo.jrp_hist` สำหรับงานแบบ Plant และ `Dev_CMMS2025.dbo.jrb_hist` สำหรับงาน Breakdown/BD
Plant code ฝั่ง CMMS แยกจากทีมช่างด้วย `CMMS_PLANT_MAP` เช่น `NKIE:NE1,HK:HK1,NK1:NK1,NK2:NK2`
ยังอาจคงค่า `jrb_job_status` / `jrp_job_status` เป็น `S_NEW`

ต้องคุยกับทีม CMMS ว่า:
- ต้องการให้ JR Online update กลับไปเป็น `S_CLOSED` ด้วยหรือไม่
- หรือให้ CMMS เป็นเจ้าของสถานะใน `jrb_hist/jrp_hist` เอง
- ถ้าให้ JR Online update ต้อง confirm field ที่ต้อง update:
  - `jrb_job_status`
  - `jrp_job_status`
  - update date/by fields ที่เกี่ยวข้อง
