# BoutiquePro

BoutiquePro is a Node.js, Express, React, and PostgreSQL retail management application.

## Requirements

- Node.js 20 or newer
- PostgreSQL 18
- PostgreSQL client tools (`pg_dump` and `pg_restore`) for database backups
- npm

## Backend setup

1. Create a PostgreSQL database named `boutiquepro_db`.
2. From this directory, install dependencies and create a local environment file:

   ```powershell
   npm install
   Copy-Item .env.example .env
   ```

3. Configure the database credentials and replace `JWT_SECRET` with a strong random value. Set a strong administrator password in `.env`.
4. Create or update the administrator account:

   ```powershell
   npm run migrate
   npm run seed:admin
   ```

   Passwords must be 12-128 characters and contain uppercase and lowercase letters, a number, and a symbol.
5. Start the API:

   ```powershell
   npm run dev
   ```

## Admin portal

```powershell
Set-Location admin-portal
npm install
npm run dev
```

Configure business information and receipt width in **System Settings**. Thermal receipts support 58mm and 80mm printers. Completed sales open the print dialog, and prior receipts can be reprinted from Sales History.

Each signed-in user can choose an Emerald, Ocean, Orchid, or Terracotta workspace theme and a Classic sidebar, Compact rail, Wide sidebar, or Top navigation layout from **Appearance**. These preferences are saved to that user's account and restored on other devices.

The portal does not persist authentication tokens or user profiles in browser `localStorage`. It uses a Secure, HttpOnly session cookie in production; the signed-in profile is loaded from the API, and themes and layouts remain stored in PostgreSQL. Local development allows the Vite origins `http://127.0.0.1:5173` and `http://localhost:5173`; if you change the portal origin, set `CORS_ORIGIN` to match it. In production, set `CORS_ORIGIN` to the exact HTTPS portal origin. Production cookie requests require HTTPS and an allowlisted origin.

All business records are stored in PostgreSQL. For online use, configure the API's `DB_*` environment variables to point to the Supabase database. The application does not automatically copy local database records; the current deployment plan starts with a fresh database.

## Reports and exports

The **Reports** area provides date-filtered sales totals, daily sales trends, cashier and payment-method summaries, product sales, current inventory valuation and reorder status, and a profit-and-loss summary. Export individual tables as CSV, download the reports as an Excel workbook, or use the browser's print dialog to save a PDF.

Profit and loss uses completed sales and refunds, recorded expenses, and the cost of restocked returns. It excludes sales tax from revenue and does not include income or overheads that have not been recorded in BoutiquePro.

## Administration and security

- **Audit Logs** records successful staff, system-setting, permission, sales, return, and security changes. Records are append-only for the application database role and visible to administrators.
- **Access Control** lets administrators customize module permissions for the built-in staff roles. Administrator permissions cannot be removed.
- **Security** supports TOTP authenticator MFA, password changes, and temporary login lockout after repeated failed attempts. Administrators can reset MFA and lockout for a staff account from Staff Management.
- MFA secrets are encrypted using `MFA_ENCRYPTION_KEY` when configured; otherwise a key is derived from `JWT_SECRET`. Keep these keys stable and backed up. Changing the encryption key requires staff to enroll MFA again.

## Database backup and restore

For the hosted production database, enable Supabase-managed backups and confirm the retention and restore options available on the selected Supabase plan. These provider-managed backups stay online and are restored through Supabase.

The command-line backup and restore scripts are optional operator tools for local development or a deliberate local export. They write/read dump files on the machine running the command; they do not upload backups to Supabase. Do not use them as the production backup policy.

Create a local PostgreSQL custom-format export when needed:

```powershell
npm run db:backup
```

Backups are saved under `backups\` by default. Set `BACKUP_DIR` to use another protected directory. The backup directory is excluded from version control; copy backups to secure off-site storage and define a retention policy.

Restore is deliberately an operator-only command. It overwrites database objects, so first create a separate backup and verify the target database:

```powershell
npm run db:backup
npm run db:restore -- .\backups\boutiquepro_db_YYYY-MM-DDTHH-MM-SS-sssZ.dump --confirm-db=boutiquepro_db
```

Replace the example file name with an existing dump under the configured backup directory. Restore runs in a single transaction and requires the explicit database-name confirmation. Install PostgreSQL client tools matching the server's major version. For managed PostgreSQL, prefer the provider's native backup and restore service.

## Development checks

```powershell
npm test
npm run test:integration
npm run test:load
Set-Location admin-portal
npm run lint
npm run build
```

The integration test requires the configured PostgreSQL database. The load check is capped at 100 requests with five workers and only accepts the local `/api/health` endpoint.

For production, configure variables from `.env.production.example` in the hosting provider's secret manager. Production startup requires PostgreSQL TLS, a non-loopback bind address, and HTTPS CORS origins.

Do not expose PostgreSQL directly to the public internet. Use TLS, firewall rules, least-privilege database accounts, protected environment variables, and tested off-site backups in production.

## Render and Supabase deployment

The root `render.yaml` defines a Render API web service and static admin portal. It uses the free API tier selected for evaluation; free web services can sleep when idle. The blueprint does not create a Supabase project or run database migrations.

1. Create a Supabase project in a region near the Render service (Frankfurt is a reasonable starting point for Ghana).
2. In Render, create services from the Blueprint and set the prompted database variables from Supabase's **Session pooler** connection details: `DB_HOST`, `DB_USER`, and `DB_PASSWORD`. Use `DB_PORT=5432`, `DB_NAME=postgres`, and `DB_SSL=true`. Supabase's shared session pooler supports IPv4-only hosts like Render and suits this persistent Node.js API. Do not use the transaction pooler for this API.
3. Generate a dedicated MFA encryption key locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and enter it as `MFA_ENCRYPTION_KEY` in Render. Render generates `JWT_SECRET`. Keep both stable; never commit them or paste them into chat.
4. Before using the new database, run `npm run migrate` from a trusted setup machine configured with the Supabase connection values. The free Render plan does not support automated pre-deploy migration commands. Re-run migrations deliberately when deploying schema changes.
5. The Blueprint wires the API hostname into the portal build. Enter the admin site's HTTPS URL for `CORS_ORIGIN` when prompted; if Render assigns a different URL, update that API variable and redeploy. After deploy, verify the Render service URLs and `https://<api-host>/api/health`. If Supabase certificate verification needs its project root certificate, set `DB_SSL_CA` to the PEM certificate in the Render API environment and redeploy.

The portal's `VITE_API_HOST` is a build-time hostname, not a secret. The backend's database credentials and encryption keys must remain in Render's environment settings.
