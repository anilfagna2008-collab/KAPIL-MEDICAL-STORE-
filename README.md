# KIPAL MEDICAL STORE

An installable, offline-first Progressive Web App (PWA) for a small store.

## Features
- Admin and Staff role selector (interface convenience only; not secure authentication).
- One combined family/customer account.
- Udhaar entries increase the balance; Jama entries reduce it.
- Transaction history and automatic balance calculation.
- Local browser storage.
- Admin backup download and JSON restore.
- Service worker caching for offline app access.

## Important data limitation
This version does not use Supabase, a server, or a database. Customer and ledger data remain in the browser storage on the device where they were entered. They do not automatically synchronize between Admin and Staff phones. Export a backup regularly and restore it on another device when needed.

## Run
Serve this repository over HTTPS (or localhost) and open the site. GitHub Pages can host the static PWA.

## Two-device automatic sync setup
This build uses the existing Supabase project for shared ledger data. It allows exactly two registered user/device pairs: slot 1 Admin and slot 2 Staff. Each device must create its own Supabase Auth email/password account. A registered account is bound to that browser's local device ID; another browser/device cannot reuse it.

### One-time Supabase setup required
1. Open the Supabase project SQL Editor.
2. Run the complete contents of \`supabase-setup.sql\`.
3. In Authentication settings, enable Email/Password sign-in. For easier first setup, email confirmation may be disabled; otherwise verify each account's email before login.
4. Open the app on the first device, create its account, and log in. It receives Admin (slot 1). Then open the app on the second device, create a different account, and log in. It receives Staff (slot 2).
5. Existing local ledger data on the first/Admin device is copied to the shared store the first time it initializes an empty cloud store.

Important: SQL setup cannot be executed by GitHub Pages; a project owner must run it once in the Supabase SQL Editor. Do not expose service-role or secret keys in this static app. The publishable key is intended for browser use with RLS enabled.

This is a two-device registration limit, not a guarantee against someone clearing browser storage and reinstalling. Device replacement requires an administrator-managed reset of the corresponding row in \`store_devices\`.
