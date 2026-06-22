# JR Online Security Scan Notes

## Dependency status

Last reviewed: 2026-06-22

- Nodemailer was upgraded to `9.0.1`, which remediates the previously reported High severity raw-message file access and SSRF issue.
- Next.js and its ESLint configuration were upgraded to `16.2.9`.
- `npm audit --omit=dev` still reports five Moderate findings:
  - PostCSS bundled under Next.js: GHSA-qx2v-qp2m-jg93.
  - `@hono/node-server` pulled through Prisma development tooling: GHSA-92pp-h63x-v22m.

`npm audit fix --force` must not be used. At the time of review it proposed incompatible downgrades to Next.js 9 and Prisma 6.

## Current mitigations

- The application does not accept user-provided CSS for PostCSS compilation.
- Prisma development tooling is not exposed as an HTTP service by JR Online.
- Uploaded files are restricted to PDF, JPG/JPEG, and PNG and are checked by extension, MIME type, signature, owner, size, count, and storage path.
- Nodemailer disables local file access and remote URL access for outgoing messages.
- Global CSP, clickjacking, MIME sniffing, referrer, permissions, and HSTS headers are configured.
- Production startup validates required environment variables and secure TLS settings.

These notes support review but do not replace formal risk acceptance by the security owner.

## Verification commands

```powershell
npm ci
npm audit --omit=dev
npm run lint
npx tsc --noEmit
npm run build
```
