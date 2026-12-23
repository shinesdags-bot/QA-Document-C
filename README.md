# QA Document Control

Browser-based quality-assurance document control for Meats 'R' Us.

## Contents

- `index.html` — dashboard markup and application logic
- `qa-backend.js` — Supabase authentication, database, storage, and permissions adapter
- `config.js` — publishable Supabase project settings
- `hark.css`, `hark-hero.css`, `hark-charts.css` — application styles
- `chart.js`, `datalabels.js`, `fflate.js`, `supabase.js` — bundled browser dependencies
- `xplicitdags-logo.jpeg` — creator mark used in the dashboard footer and print/PDF output

## Run locally

Serve this folder from a local HTTP server; opening `index.html` directly from the file system is not supported reliably because authentication, modules, and storage requests require an HTTP origin.

The Supabase project configured in `config.js` must be available. The browser key is publishable, but access control must remain enforced by Supabase Row Level Security, RPC functions, and the `file-url` Edge Function.

Install Node.js, then run `npm test` to validate the project files and `npm run build` to create a deployable `dist/` folder. The build is dependency-free and copies the static application assets without bundling or transforming them.

## Deploy

Deploy the entire folder to any static web host. Keep the following files at the same public path as `index.html`:

- `config.js`
- `qa-backend.js`
- `native-bridge.js`
- `chart.js`, `datalabels.js`, `hark-charts.js`, and `fflate.js`
- all CSS files and image assets

After deployment, configure the Supabase authentication redirect URL to the deployed page URL. Test registration, email confirmation, password recovery, and sign-in before inviting users.

## Roles

- **Viewer** — read documents and approved files
- **Editor** — edit documents, upload files, and operate the Audit Folder
- **Admin** — manage users, delete documents/files, restore backups, and access administrative logs

New accounts remain pending until an Admin approves them.

## Storage and backups

The current browser limits are 25 MB per file and 1 GB total storage. Supported uploads include PDF, DOCX, XLSX, and common image formats. Backups contain dashboard data and file manifests; stored binary files remain in Supabase Storage.

Keep backup files outside the web root and test a restore with an Admin account before relying on the backup process operationally.

The **Print / Save as PDF** action creates a print-optimized inspection checklist. In the browser print dialog, choose **Save as PDF** to create the PDF. **Save backup** downloads a JSON backup with the dashboard records, activity log, audit sessions, and file manifest. **Load backup** validates and restores the JSON through the normal permission-controlled save path; binary files are uploaded back into secure storage.

When Supabase is temporarily unavailable after a successful sign-in, the dashboard can display the last successful dataset from local browser storage in read-only mode. No edits or uploads are allowed offline. The cache is removed when the user signs out, but shared or unmanaged computers should still be treated as unsuitable for this application because cached QA data may be sensitive.

## Security boundary

This repository contains only the browser client. The following controls must be reviewed and maintained in the connected Supabase project:

- Row Level Security policies for every table
- RPC functions used for document writes, retention, PINs, access administration, and backups
- The `file-url` Edge Function and its storage bucket policies
- Authentication redirect URLs, email confirmation, and password recovery settings

The client disables controls for lower roles, but that is only a usability layer. Database policies and server-side functions must independently reject unauthorized reads, writes, file actions, and administrative operations. Do not treat the publishable key in `config.js` as a secret.

## Validation

The project has no automated test suite or build pipeline. Before release, verify authentication, role restrictions, document edits, file upload/download, archive retention rules, backup/restore, CSV export, printing, and mobile layout against the connected Supabase environment.
