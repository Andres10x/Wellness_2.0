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

Edits stay in this browser's unencrypted localStorage under `kinwell.demo.v1`. To restore the fictional sample, remove only that key in browser developer tools and refresh. There is no multi-user synchronization. No external integrations run in this view.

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
