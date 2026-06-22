# JR Online Server Scan Checklist

## Release package

- [ ] Use a reviewed commit or release tag.
- [ ] Do not copy `.next`, `node_modules`, `.git`, `.env`, `uploads/tmp`, logs, or developer tooling from the development machine.
- [ ] Generate the `release/jronline-scan-source` folder and ZIP with `powershell -File scripts/create-scan-package.ps1` when Git deployment is unavailable.
- [ ] Verify the package checksum before transferring it to the server.

## Windows Server and IIS

- [ ] Install the approved Node.js 22 LTS release.
- [ ] Run JR Online with a dedicated non-Administrator service account.
- [ ] Grant that account read access to the application and modify access only to `uploads` and required log locations.
- [ ] Bind IIS to HTTPS port 443 with a trusted certificate.
- [ ] Reverse proxy IIS to Node.js on loopback only.
- [ ] Do not expose Node.js port 3000 to the LAN.
- [ ] Allow inbound access only from the approved user and scanner networks.
- [ ] Configure request limits to support the 10 MB per-file application limit without allowing unnecessarily large requests.

## Environment

- [ ] Copy `.env.production.example` to `.env` on the server and replace every placeholder.
- [ ] Generate a unique `SESSION_SECRET` containing at least 32 random characters.
- [ ] Set `APP_BASE_URL` to the final HTTPS URL.
- [ ] Set `DB_ENCRYPT=true`.
- [ ] Set `DB_TRUST_SERVER_CERTIFICATE=false` and install a trusted SQL Server certificate chain.
- [ ] Set `SMTP_REJECT_UNAUTHORIZED=true`.
- [ ] Keep `.env` outside source control and restrict its filesystem permissions.
- [ ] Run `npm run prestart` and confirm validation passes.

## Database and storage

- [ ] Back up the JR Online database before deployment.
- [ ] Confirm the application database account has only required SELECT, INSERT, and UPDATE permissions.
- [ ] Verify database roles and remove obsolete test data after approval.
- [ ] Create `uploads/tmp` and `uploads/jr` with service-account-only write permission.
- [ ] Configure backup and disk monitoring for `uploads/jr`.

## Build and verification

- [ ] Run `npm ci` on the server.
- [ ] Run `npm run build` successfully.
- [ ] Run the application through the approved service wrapper.
- [ ] Confirm security headers over the public HTTPS URL.
- [ ] Test LDAP login and verify removed development logins no longer work.
- [ ] Test PDF, JPG, and PNG uploads and verify unsupported files are rejected.
- [ ] Test SMTP using an approved recipient.
- [ ] Complete one JR draft, submit, approval, assignment, acceptance, and attachment-access flow.
- [ ] Save the dependency scan output and approved risk notes with the release evidence.
