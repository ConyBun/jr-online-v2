# JR Online Security Scan Notes

## Dependency status

Last reviewed: 2026-06-22

- Nodemailer was upgraded to `9.0.1`, which remediates the previously reported High severity raw-message file access and SSRF issue.
- Next.js and its ESLint configuration were upgraded to `16.2.9`.
- PostCSS is overridden to patched version `8.5.10`, remediating GHSA-qx2v-qp2m-jg93 in the Next.js dependency tree.
- `@hono/node-server` is overridden to patched version `1.19.13`, remediating GHSA-92pp-h63x-v22m in Prisma development tooling.
- `npm audit --omit=dev` reports zero known vulnerabilities after applying the targeted overrides.

`npm audit fix --force` must not be used because it can propose incompatible framework downgrades. Dependency overrides must remain covered by clean install and production build verification.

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
