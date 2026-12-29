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