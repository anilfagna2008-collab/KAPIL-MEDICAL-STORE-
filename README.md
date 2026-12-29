# KIPAL MEDICAL STORE

An installable, offline-first Progressive Web App (PWA) for a small store.

## Features
- One Admin login/account used on two registered devices.
- Both devices have full Admin access.
- One combined family/customer ledger.
- Udhaar entries increase the balance; Jama entries reduce it.
- Transaction history and automatic balance calculation.
- Offline local saving, automatic online sync and live updates between the two devices.
- Admin backup download and JSON restore.

## Two-device automatic sync setup

The app uses the existing Supabase project for shared ledger data. It allows exactly two browser/device registrations, both belonging to the same Admin account. You do not need a separate Staff account.

### One-time Supabase setup required
1. Open the Supabase project SQL Editor.
2. Run the complete, latest contents of `supabase-setup.sql`. This also updates an earlier two-account setup: it keeps the first Admin device and frees the second slot if it belonged to a different Staff account.
3. In Supabase Authentication settings, enable Email/Password sign-in. Email confirmation may be left on (verify the account email before login).
4. On the first device, create the one Admin account (only once) and log in.
5. On the second device, choose **Log in**, and enter the exact same Admin email and password. Do not create another account.
6. Existing local ledger data on the first device is copied to the shared store when it initializes an empty cloud store.

After setup, saving udhaar/jama on either device syncs to the shared account when internet is available. If a device was offline, it attempts to sync when it reconnects. Keep both devices signed in to the same Admin account.

Important: SQL setup must be run once by the project owner in Supabase SQL Editor; GitHub Pages cannot run it. Never expose a service-role or secret key. The browser publishable key is intended for use with RLS enabled.

The two-device limit is enforced by registered browser device IDs; clearing browser storage or reinstalling can change a device ID and may require an administrator reset in `store_devices`.
