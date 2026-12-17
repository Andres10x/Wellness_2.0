# Kinwell · Family health

Local prototype with fictional data only. No real patient data. This is a record organizer, with no diagnosis or genetic risk calculation.

## Launch

Use Node.js 24 and npm from the repository root.

```sh
npm ci
npm run dev
```

Open http://localhost:5173/ in a browser on the same machine. No credentials or external services are needed. The Node process on port 3000 serves the pre-existing studio API. For the medical UI alone, run `npx vite` instead. Use `npm run build` for type checking and the production build, then `npm start` to serve it at http://127.0.0.1:3000/.

- Select a person, expand a history category and choose **Add record**. Select an existing entry to edit. Choose **Conditions** and answer Yes to reveal the age field.
- Add a relative with up to two existing parents. Drag to arrange cards, pan the canvas, zoom or select **Auto layout** to restore generation positions. Manual positions are temporary.
- Search the tree to highlight matching profiles. Browse **Health records** for the full search list. **Preventive care** groups repeated condition names and stores personal checklist progress.

Edits stay in this browser's unencrypted localStorage under `kinwell.demo.v1`. To restore the fictional sample, remove only that key in browser developer tools and refresh. The local demo simulates three separate accounts within one browser. It provides no authentication or cross-device synchronization. Without Supabase settings this view runs entirely locally.

## Family accounts and invitations

With both Supabase variables blank, select **Demo links**. From Emma, choose Ethan Miller and ethan@example.com. Create an invitation, switch the demo account to Ethan, choose Emma Miller as the sender's profile in his tree and accept. Switch back to see the connected address. Anyone using this browser can switch fictional users. No email is delivered. The demo uses separate local trees and a shared fictional inbox on the same origin.

### Enable verified accounts

1. Use a dedicated Supabase project. Run supabase/migrations/20261214000000_households.sql once in its SQL editor. This migration is independent of the earlier studio migration.
2. Enable email/password authentication and **Confirm email**. Disable anonymous sign-ins. Configure the Auth site URL and redirect allowlist for the deployment, including the trailing slash (https://andres10x.github.io/Wellness_2.0/). Configure an SMTP provider in Supabase Auth for confirmation messages to people outside your project team.
3. For local development, set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local and restart Vite. For GitHub Pages, add both as Actions repository **variables** under Settings → Secrets and variables → Actions → Variables. Use the HTTPS project URL and sb_publishable_ key only. Never use secret or service role keys. Re-run the entire Pages workflow including the build.
4. Register and verify two test accounts on separate browsers. Each account starts with a private tree. Add a profile for the other person in each tree. Open **Family links**, select the relative and enter their email. Create the invitation and use the mail app link to send an optional notice yourself. The recipient signs in with the invited address, opens **Family links**, picks the matching local profile and accepts. Open the panel or refresh it to fetch changes.
5. Check both directions, decline, cancellation and disconnection. Pending requests expire in seven days. An invitation reveals the sender's verified email to the recipient. Connections are pairwise. They never grant access to another person's tree or records. Sign out from Family links. Demo data is never imported into accounts.

Use fictional health data only. GitHub Pages shares an origin with other projects on the same host. For any sensitive deployment use an isolated domain, review authentication and session storage, add abuse controls and complete a security and regulatory assessment.

Run node tests/accounts.mjs against the demo server. To run the mocked authentication test, start a separate server with VITE_SUPABASE_URL=https://kinwell.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 5188, then run node tests/account-api.mjs. The mock intercepts requests locally. npm test includes simulated PostgreSQL access checks.

## Verification and architecture

Run `npm run test:health` with Vite running at port 5173 and Chromium at /usr/bin/chromium. It uses fresh browser contexts and checks desktop, tablet and phone widths. Run `npm test` for the existing server and interoperability tests.

Vue Router mounts the tree and records views. The Pinia store in src/health/data.ts owns local reads, writes and validation. Profile and Edit are shared across views. See [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) for limitations and future milestones.

Avatars are generated locally with DiceBear, adapted from [Personas by Draftbit](https://personas.draftbit.com/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), with customized colors and features.

---

The following notes apply only to the separate legacy studio at `/?studio`. Its settings and data are independent of the medical demo.

## Earlier workflow and family studio (optional)

A visual editor for a member onboarding workflow. Steps describe a plan. Saving does not send emails, schedule actions or run automations.

## Local development

Use Node.js 24 and run `npm ci`, then `npm run dev`. Open /?studio on port 5173. Vite proxies /api to the Node server on port 3000.

Click a library item to add it, click a card to edit it, and drag between handles to connect cards. Select a connection and press Delete to remove it. Save explicitly before refreshing.

## Verification

- `npm test` runs the API integration test against in-memory SQLite.
- `npm run build` checks TypeScript and builds the UI. Use `npm start` to serve the build and API together on loopback port 3000.
- For the browser smoke test, stop any dev server and run `DB_PATH=:memory: npm run dev`. Run `node tests/editor.mjs` in another terminal with Chromium installed at /usr/bin/chromium. This adds a step to the running workflow.

## Family tree

In the studio open **Family tree** or /?studio#family. Add people, select up to two parents with Ctrl/Cmd or the native multiple selector, and select a card to edit or remove it. Drag cards temporarily. Auto layout uses ELK and runs after each save. Pinia holds the graph, limited to 300 people. Vue Flow renders both editors with Tailwind utilities and custom CSS.

With both Supabase variables absent, the demo uses browser local storage for the tree and the unauthenticated loopback Node/SQLite API for workflows. Use synthetic data only. Run `node tests/family.mjs` against the demo dev server with Chromium installed. Demo records do not migrate to cloud accounts.

## Supabase

1. Apply the SQL under supabase/migrations once to a fresh Supabase project. Enable email/password auth and configure confirmation redirect URLs.
2. Copy .env.example to .env.local and set the project URL and **publishable** key. Never use a service role or secret key. Restart Vite or rebuild.
3. Register, confirm by email, then sign in. Each user starts with an empty family and a sample workflow. Both editors use Supabase directly with owner policies and version checks. Documents use the private wellness-docs bucket (PDF/JPEG/PNG, 10 MB each). Sign out from the family panel.
4. Deploy the configured dist as static files over HTTPS. Keep the local demonstration API private. Test isolation with two actual users before deployment. The automated test uses PGlite and simulated auth and storage schemas.

This starter has no clinical security certification, audit trail or compliance review. Keep real health data out until suitable controls have been reviewed.

## Interoperability

Export FHIR R4 produces a collection Bundle of Patient and RelatedPerson resources for parent links. This is a one-way demographic export. Validate against the recipient's profiles before exchange. Native builds invoke the platform share sheet with the JSON text.

For MCP configure a stdio client with command `node` and the absolute path to server/mcp.ts as its sole argument. The check_family tool validates caller-provided version and people fields (id, name and parents per person). It reports counts and graph validity without accessing the database. Use synthetic input only.

## Mobile

On a fresh checkout run `npm run build`, then `npx cap add android` and/or `npx cap add ios` once. Native projects are generated and ignored. Run `npm run mobile` to rebuild and sync. Use Android Studio with Android SDK or Xcode on macOS for device testing and signing. Replace the placeholder app ID in capacitor.config.ts before generation for release. Without Supabase the native demo offers only the family view because SQLite workflows require the desktop server.

### Email confirmation recovery
If a link opens localhost, correct both Supabase Authentication URL settings above. Try signing in first. For an unconfirmed account enter the email on the sign-in screen, select **Resend confirmation email**, and open only the newest link once.

To test with simulated Auth, run `VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --base /Wellness_2.0/ --port 5191` and run `node tests/confirmation.mjs` in another terminal.

### Autosave in the health app
Valid member and record changes save after 450 ms of inactivity. Done, Escape and Close flush complete edits. Incomplete fields require correction or explicit discard. Dragging cards, resetting layout and changing checklist items also save. Signed-in users write to their private Supabase tree. The demo writes to browser storage. Wait for **Saved** before leaving. Failed changes remain in memory only. Retry before refreshing. If someone edited the tree elsewhere, preserve your edits separately and reload to resolve the version conflict.

For the simulated slow-write and retry test, run the confirmation test server above on port 5193 without the base flag, then run `node tests/autosave.mjs`.

### Profile pictures
Open a member’s profile, select Edit profile and choose an illustration or upload a JPG, PNG or WebP up to 10 MB. Reset restores the original illustration. Use fictional images only. The browser center-crops and re-encodes the image as a 160 × 160 JPEG. Only the thumbnail is saved in the tree, which has a shared 1 MiB database limit. Family links do not share pictures. Run `node tests/avatar.mjs` against the local demo.

### Procedure dates and documents

Use fictional files only. In Add record or Edit record, choose Procedures, enter a name and optionally select a date and one PDF, PNG or JPEG up to 5 MB. Reopen the record to download or remove the file. File signature checks do not scan for malware.

Demo mode saves files in unencrypted IndexedDB (`kinwell.procedures`) separately from localStorage. Clearing only the tree leaves files behind. Clearing browser data can permanently remove demo files.

For verified accounts, apply `supabase/migrations/20261218000000_procedure_documents.sql` once before enabling uploads. Verify the private bucket and owner-folder policies with two test accounts. Check for overlapping storage policies that grant broader access. The tree stores metadata only. Failed saves or interrupted deletions can leave unlinked objects. Reconcile these against saved records before any cleanup. Preserve the bucket and back up tree metadata before rollback because older clients may discard unknown fields on save.

With the demo server running, run `node tests/procedures.mjs` for browser checks and `npm test` for simulated storage policy checks.
