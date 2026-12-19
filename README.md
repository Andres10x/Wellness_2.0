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
- Enter a date of birth to calculate age. Existing profiles keep their recorded age until a birth date is supplied. For deceased relatives, enter the date of death if known to calculate age at death. Changing back to Alive clears the date and cause of death.
- Add a relative with up to two existing parents. Drag cards to save their positions. Pan, zoom or select **Fit tree** to change the view while keeping your arrangement. Solid Vue Flow lines show saved parent links. A dashed line connects a separate branch to you unless its connecting member is a cousin. This does not change parent records.
- To remove a relative you added, select their card and choose **Delete family member** below **Add record**. If prompted, disconnect the Family link or cancel the pending invitation first. Review the records, files and parent links affected and confirm **Delete member**. Deletion is permanent. Children and other relatives keep their profiles. Your own profile and profiles visible only through someone else's sharing are protected.
- Search the tree to highlight matching profiles. Browse **Health records** for the full search list. **Preventive care** groups repeated condition names and stores personal checklist progress.

Edits stay in this browser's unencrypted localStorage under `kinwell.demo.v1`. To restore the fictional sample, remove only that key in browser developer tools and refresh. The local demo simulates three separate accounts within one browser. It provides no authentication or cross-device synchronization. Without Supabase settings this view runs entirely locally.

### Meal plans

Open **Meal plans** (`/Wellness_2.0/meal-plans/` on Pages). Choose a day to see breakfast, lunch and dinner. **Recipe** shows amounts for one example serving and preparation steps. **Swap** changes just that meal. Use **Preferences** for a mixed, vegetarian or plant-based menu and extra exclusions. **Grocery list** counts uses across the displayed week. Check marks last while you stay on that week.

The planner runs in the browser using 30 local recipes. It checks the adult account owner's condition and allergy names. It ignores notes, files and relatives. High blood pressure, blood sugar and cholesterol or coronary artery disease entries influence meal order. Coeliac disease excludes wheat pasta and oats. Lactose intolerance excludes yoghurt. Named allergies and ingredient exclusions also apply to swap options and the grocery list. A previously saved swap must still pass all filters. Unrecognised allergy names, some complex conditions such as chronic kidney disease, and missing adult profiles pause suggestions. Empty meal slots keep all restrictions in place.

These are general meal ideas for fictional data. They do not establish daily nutritional adequacy or assess medicine interactions, product labels or cross-contact. A registered dietitian can set individual portions and medical restrictions. Guidance draws on [Canada’s food guide](https://www.canada.ca/en/health-canada/services/food-guide/eating-support/cooking/make-healthy-meals-plate.html), [Health Canada’s food allergy guidance](https://www.canada.ca/en/health-canada/services/food-nutrition/food-safety/food-allergies-intolerances/food-allergies.html), [DASH](https://www.nhlbi.nih.gov/health/dash-eating-plan), [CDC diabetes meal planning](https://www.cdc.gov/diabetes/healthy-eating/diabetes-meal-planning.html) and [NIDDK coeliac guidance](https://www.niddk.nih.gov/health-information/digestive-diseases/celiac-disease/eating-diet-nutrition).

The owner’s existing tree stores only the optional `mealSettings` preferences and the most recent 84 swaps. Family sharing omits these settings. The local demo uses its existing browser storage. No migration, external meal service or API key is needed. Use `npm test` for the planning and access rules and `node tests/meal-plans.mjs` with the demo server for browser checks.

### Fitness

Open **Fitness** (`/Wellness_2.0/fitness/` on Pages). Choose **Set goal** to set an activity goal, workouts per week and available time. **Log workout** records a completed session. **Start workout** runs a guided timer with a warm-up, exercises and a cool-down. Keep the page open. Review recordings and imports before saving. Test with fictional data only.

Under **Connect devices** you can use any of these sources.

- **Apple Watch or wearable** — In the native iPhone build, first sync the watch to Apple Health. For a ring or another tracker, enable workout sharing in its companion app with Apple Health or Android Health Connect. Request read access in Kinwell and select the sessions to save. Sync on demand covers 28 calendar days. The website cannot read these phone stores directly. Availability depends on the companion app and the data it writes.
- **Gym equipment** — Use a secure context (HTTPS or localhost) with [Web Bluetooth](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API) support. Pick a Bluetooth Fitness Machine Service indoor bike, treadmill or rower, or a standard Heart Rate Service sensor. Start and stop the machine yourself. Recording starts at the first valid reading. Keep the screen awake. Disconnecting or losing the signal for 20 seconds ends the recording at the last reading. Device support varies. Proprietary protocols and machine control are outside this feature.
- **Export file** — Choose a TCX activity export or a UTF-8 CSV up to 5 MB. The header is `start,activity,minutes,distanceKm,averageBpm`. An example row is `2026-01-02T09:30,Walking,20,1.4,`. Start times use local time unless an offset or Z is present. The two last fields can be empty. TCX imports use lap totals. File contents, GPS tracks and device identifiers are discarded.

The chart uses the last seven local calendar days. The coach suggests a short session for an adult account owner, considers typical duration over 28 days and uses effort feedback to rank similar activities after three ratings. A recent hard effort, shorter sleep than usual, recent strength training for a strength goal or reaching the weekly target can prompt recovery. Optional [on-device AI](https://developer.chrome.com/docs/ai/prompt-api) can choose among predefined sessions using the goal and up to 12 recent workout summaries. It requires browser and hardware support, may require a download and never receives medical records. The built-in coach works without a model. These are general activity ideas. Check personal restrictions with a qualified professional.

The optional `fitness` field in the existing owner-scoped tree holds the goal and up to 500 workout summaries. Identical starts and sessions overlapping by at least 80% of the longer duration are treated as duplicates. No new migration, cloud AI service or API key is needed. Before rolling back, back up test records and avoid writes from older clients that can drop this field. Run `npm test`, `node tests/fitness.mjs` with the demo server, and `node tests/account-api.mjs` with the mock configuration below. Verify the physical sensors and phone permissions separately before release.

### Personal record assistant

Open **Health records** and select **Explain** beside an entry. Use **My records only** to filter to your own profile. Read the original note alongside the plain-language guide, ask about a term such as “What does ECG mean?” or select **Questions for my visit**. Select the record itself to open the member profile as before.

The assistant works on one entry from the current account’s records list. It has no access to additional family trees or attached files. It does not save questions or answers. Closing the assistant clears its state. Built-in definitions, note explanations and suggested questions work without an AI model or API key.

On supported devices, the browser’s [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) can also simplify the wording. If a model download is required, the user must choose it explicitly. **Simplify with AI** and questions the guide cannot answer can use an available local model. Each request uses a fresh session with only the category, record title, note and question. Kinwell sends none of this text to an external AI service. Browser and device support vary.

Use fictional data only. These explanations are educational and have not been clinically reviewed. AI can make mistakes. Confirm medical interpretations with a clinician. No database or account permission changes are required.

Run `npm test` for the glossary and note tests. With the demo running, use `node tests/record-assistant.mjs` for browser checks including simulated browser AI, cancellation, privacy and switching demo accounts.

### Connect your AI or medical app

Use fictional entries only. This separate feature gives a third party temporary read access. The built-in record assistant works without a connection.

1. Sign in with a verified Kinwell account. Go to **Health records → Connect apps** or **My profile → AI & medical apps**. Add at least one record to your own profile.
2. Select **New connection**, choose an app type, give it a label and choose 1 hour, 24 hours or 7 days. Select 1–50 records. Categories, titles and procedure dates are shared. Notes are off by default. Review the text for personal information before authorising. Relatives, attachments, account details and wearables are excluded.
3. Copy the URL and save the token in the receiving app’s secret settings. The one-time display closes after five minutes or when you select **Done**. Never put tokens in a URL, chat, log, public file or Kinwell label. Use a separate token per app.
4. Check **My connections** to see expiry and last use. **Revoke** removes the connection and blocks new reads. The receiving app may retain earlier copies. Revoke lost tokens and issue a new one if needed.

**AI assistant.** Configure a remote [Streamable HTTP MCP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) server that supports a custom bearer token. Clients requiring OAuth alone are unsupported. If the client supports Agent Skills, place the optional [SKILL.md](public/kinwell-medical/SKILL.md) in a `kinwell-medical` directory within its skills location. The connection works without this file. Try “Explain my biopsy record in everyday language and suggest two questions for my clinician.” The external AI controls its own output and retention.

The server offers `list_records`, `explain_record`, `define_medical_term`, `prepare_visit` and the `understand_my_record` prompt. Record numbers are local to the current selection. The glossary and prompts support educational explanations only. Unknown or missing facts require clinician confirmation.

**Medical app.** Download the OpenAPI description from **Connect apps** and import it into a compatible server-side client. The download includes the project URL and no credentials. The [FHIR R4 collection](https://hl7.org/fhir/R4/bundle.html) has a temporary Patient reference, text-based entries and fresh IDs on each request. Unknown statuses and dates remain unknown. Do not use these IDs for matching or automatically append repeated exports. Validate the receiving platform’s profiles and code requirements separately. SMART on FHIR, chart import and writing records are outside this interface.

| Route under `<project-url>/functions/v1/kinwell-connect` | Token | Response |
| --- | --- | --- |
| `POST /mcp` | MCP | Stateless JSON-RPC, one message up to 16 KiB. Send JSON and accept both JSON and event streams. |
| `GET /v1/records` | API | JSON object with a `records` array |
| `GET /v1/fhir` | API | `application/fhir+json` collection Bundle |

Use HTTPS with `Authorization: Bearer <token>`. Browser-origin requests and query strings are rejected. Stop on 401. A 409 means a shared field or position changed. Review the selection and reissue the connection. A 429 means the token hit the 60-request limit for the minute. Wait 60 seconds. Use limited backoff for 503. Avoid caching or logging responses.

#### Backend setup and recovery

1. For a new project, complete verified account setup below. Apply `supabase/migrations/20261218051332_personal_record_connections.sql` once after the households migration. Check migration history first. The table uses owner-only row level security with restricted column permissions. The private function compares fingerprints of the exact shared fields and their positions against the current personal profile.
2. Deploy `kinwell-connect` from the repository root using `supabase functions deploy kinwell-connect --project-ref "$PROJECT_REF"` after approval. Keep the function-specific config in `supabase/config.toml`. The handler checks a separate 256-bit bearer credential on every request in place of Supabase user JWTs. Only the Edge Function uses the hosted service credential to call the fixed redemption RPC. Keep all service credentials out of Vite and client apps.
3. Run `npm test` for simulated PostgreSQL permissions, the MCP client and API checks. Run `node tests/record-connections.mjs` with the mock server on port 5188 described below. Check missing and invalid tokens for HTTP 401 on each deployed route. With a dedicated fictional account, confirm the selected fields, then revoke and verify 401 again.
4. To suspend access during an incident, revoke service-role execution on `public.kin_record_access(text,text)` and revoke authenticated insert privileges on the six grant input columns listed in the migration. Leave owner deletion available. Reverting the web build alone leaves valid tokens usable. Restore a tested function and the migration’s explicit privileges only after review. Keep the table intact.

## Family accounts and invitations

With both Supabase variables blank, open the top-right account menu and select **Family links** below **My profile**. From Emma, choose Ethan Miller and ethan@example.com. Create an invitation, switch the demo account to Ethan, choose Emma Miller as the sender's profile in his tree and accept. Switch back to see the connected address. Anyone using this browser can switch fictional users. No email is delivered. The demo uses separate local trees and a shared fictional inbox on the same origin.

### Enable verified accounts

1. Use a dedicated Supabase project. Run supabase/migrations/20261214000000_households.sql once in its SQL editor. Then apply `supabase/migrations/20261220000000_family_access.sql` followed by `supabase/migrations/20261221000000_shared_tree_positions.sql` before deploying the updated Family links client. These migrations are independent of the studio migration.
2. Enable email/password authentication and **Confirm email**. Disable anonymous sign-ins. Configure the Auth site URL and redirect allowlist for the deployment, including the trailing slash (https://andres10x.github.io/Wellness_2.0/). Configure an SMTP provider in Supabase Auth for confirmation messages to people outside your project team.
3. For local development, set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local and restart Vite. For GitHub Pages, add both as Actions repository **variables** under Settings → Secrets and variables → Actions → Variables. Use the HTTPS project URL and sb_publishable_ key only. Never use secret or service role keys. Re-run the entire Pages workflow including the build.
4. Use two test accounts on separate browsers. From the first account, add a relative, open **Family links**, choose the relative and enter their email. Choose **Share entire tree as Viewer** for automatic read-only sharing of family profiles, or set a narrower scope. Create the invitation and use the mail app link for an optional notice. The recipient verifies the invited email and can accept one or more matching invitations during profile setup. For an existing account, select **Review** or open **Family links**. Use **Accept and import** to add the sender automatically, or select their existing local profile to avoid a duplicate. Unchecked invitations remain pending.
5. Check both directions, decline, cancellation and disconnection. Pending requests expire in seven days. An invitation reveals the sender's verified email to the recipient. Connections are pairwise. They default to Private. The sender can grant access to specific profiles or the entire tree. Use **Log out** in the account menu to sign out. Demo data is never imported into accounts.

Use fictional health data only. GitHub Pages shares an origin with other projects on the same host. For any sensitive deployment use an isolated domain, review authentication and session storage, add abuse controls and complete a security and regulatory assessment.

Run node tests/accounts.mjs against the demo server. To run the mocked authentication test, start a separate server with VITE_SUPABASE_URL=https://kinwell.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 5188, then run node tests/account-api.mjs. The mock intercepts requests locally. npm test includes simulated PostgreSQL access checks.

## Verification and architecture

Run `npm run test:health` with Vite running at port 5173 and Chromium at /usr/bin/chromium. It uses fresh browser contexts and checks desktop, tablet and phone widths. Run `npm test` for the existing server and interoperability tests.

Everyone uses the same page addresses, including `/Wellness_2.0/`, `/Wellness_2.0/profile/` and `/Wellness_2.0/records/` on GitHub Pages. Signing in selects the account. Sending a URL grants no access to the sender’s data. Use separate browser profiles to keep two accounts signed in on one device.

Vue Router uses browser history under the configured Vite base. Register each new page in `src/health/paths.ts` and `src/health/start.ts`. The build generates a directory index for each route so a direct visit or reload works on static hosting. Existing Kinwell bookmarks such as `#/records` open the matching page. With both Supabase variables blank, run `npm run build:pages && node tests/clean-urls.mjs` to check the static build without a fallback server. The simulated Auth test under **Email confirmation recovery** checks two sessions at the same address.

Run `node tests/delete-member.mjs` against the demo and `node tests/delete-member-account.mjs` against the mocked account server on port 5188. Deletion waits for the versioned tree save before removing files that no other entry references. If the save fails, refresh to check the stored tree before trying again. A completed disconnection remains in effect even if profile deletion is cancelled.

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
Valid member and record changes save after 450 ms of inactivity. Done, Escape and Close flush complete edits. Incomplete fields require correction or explicit discard. Dragging cards and changing checklist items also save. Signed-in users write to their private Supabase tree. The demo writes to browser storage. Wait for **Saved** before leaving. Failed changes remain in memory only. Retry before refreshing. If someone edited the tree elsewhere, preserve your edits separately and reload to resolve the version conflict.

For the simulated slow-write and retry test, run the confirmation test server above on port 5193 without the base flag, then run `node tests/autosave.mjs`.

### Profile pictures
Open a member’s profile, select Edit profile and choose an illustration or upload a JPG, PNG or WebP up to 10 MB. Reset restores the original illustration. Use fictional images only. The browser center-crops and re-encodes the image as a 160 × 160 JPEG. Only the thumbnail is saved in the tree, which has a shared 1 MiB database limit. Family links do not share pictures. Run `node tests/avatar.mjs` against the local demo.

### Medical history documents and dates

Use fictional files only. In **Medical history → Add record** or **Edit record**, complete the required fields. Conditions, Medications, Allergies, Procedures and Immunizations each support an optional **Document date** and one PDF, PNG or JPEG up to 5 MB. For Procedures, the procedure date and the date on the report can differ. Search Health records by document date using YYYY-MM-DD.

Reopen a record to download or remove its file. Removing the file leaves the document date editable. Attachments and document dates stay out of Family links, AI and medical app exports. File signature checks do not scan for malware.

Demo mode saves files in unencrypted IndexedDB (`kinwell.procedures`) separately from localStorage. Clearing only the tree leaves files behind. Clearing browser data can permanently remove demo files.

For verified accounts, apply `supabase/migrations/20261218000000_procedure_documents.sql` once before enabling uploads. Verify the private bucket and owner-folder policies with two test accounts. Check for overlapping storage policies that grant broader access. The tree stores metadata only. Failed saves or interrupted deletions can leave unlinked objects. Reconcile these against saved records before any cleanup. Preserve the bucket and back up tree metadata before rollback because older clients may discard unknown fields on save.

With the demo server running, run `node tests/procedures.mjs` for browser checks and `npm test` for simulated storage policy checks.

### My profile and wearables

Open **My profile** from the account menu. Edit the existing name, date of birth and photo, view account email or open personal medical history. Use fictional information and synthetic device readings only.

- Web users can enter totals or import a UTF-8 CSV (64 KB maximum) with the header `date,steps,sleepMinutes` and rows such as `2026-01-02,7100,450`. Use whole numbers, one row per local date. Leave a metric blank to preserve its saved value. Review before saving. Remove a day from the history to free space when the 366-day limit is reached.
- Native builds read the last seven days on request. Sync Apple Watch to Apple Health, or enable health sharing from a supported ring or tracker app to Apple Health or Android Health Connect. Grant read access to steps and sleep. Availability varies by device, metric and companion app. Repeat the sync to refresh. Manage permissions in the phone’s health settings.
- Sleep uses local noon-to-noon windows ending on the displayed day. Overlapping sleep intervals count once. Awake and in-bed stages are excluded. Sessions without stages use session length as an estimate. Missing readings are excluded from averages. Today's totals may be partial.
- Only confirmed totals are stored in the existing owner-scoped tree or unencrypted browser demo storage. No new database migration is needed. Older clients may drop the optional habits field when saving. Back up test records before rolling back.

Run the native setup above and use `npm run mobile`. The sync hook adds the read purpose and HealthKit entitlement to fresh iOS projects and removes unrelated Android plugin permissions. In Xcode verify the signing team, provisioned app ID and HealthKit capability, including for custom entitlement files. Inspect the merged Android manifest for READ_STEPS, READ_SLEEP and READ_EXERCISE only among health permissions. Fitness requests workout access separately from steps and sleep. Test denied, partial and granted access on test devices before distributing. Review the prototype privacy notice and complete clinical data privacy and regulatory review before any real use.

Run `node tests/habits.mjs` against the demo server. It covers simulated native responses and the web flow. The mocked account test uses `VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 5193` and `node tests/autosave.mjs`.

### Shared tree layouts

The **Layout** selector above the tree lets a recipient follow a sender’s layout or choose **My layout** to move cards. A saved personal arrangement takes priority on opening the tree. Otherwise the largest eligible shared layout opens automatically. Refresh the tree to see a sender’s latest saved changes. The selected view lasts until the tree is reopened.

The shared view uses the sender’s saved coordinates and keeps the viewer marked **You**. With whole-tree access, members without saved positions follow the sender’s automatic layout. A partial grant offers a layout when at least two shared positions are available. The recipient’s other cards are placed around the shared ones. Switching views does not write shared positions into either account.

Run `node tests/shared-layout.mjs` against the demo server to check all 30 card positions at desktop and phone widths.

The layout migration replaces only `public.kin_shared`. Its response adds numeric X and Y coordinates for permitted profiles. For rollback, replace this function using the earlier definition from `20261220000000_family_access.sql` with `CREATE OR REPLACE FUNCTION`, retaining its signature and grants. The client falls back to automatic placement when positions are missing.

### Family link access

Open the account menu in the top-right corner and choose **Family links** below **My profile**. The dedicated page at `/Wellness_2.0/family-links/` on GitHub Pages lists connections and invitations, with incoming requests first. The invitation banner’s **Review** link goes to the same page.

The sender owns their tree. Access is one-way. Existing links and new invitations default to **Private** (email only). In Family links, set the access level when inviting someone or choose **Manage access** on a pending or accepted invitation. The recipient can open **View shared profiles** after accepting. Accepted links load automatically on sign-in. Kinwell checks for invitations every minute while active and when returning to the app. Open Family links to refresh immediately. The tree shows authorised profiles without copying them into your saved tree. Revoked access removes the shared profiles on refresh. An automatic acceptance choice creates a local “Linked relative” entry for the sender. Their authorised name appears on the tree until access changes or you set your own local name. A sender and recipient are matched by their link, and two different senders can share separate profiles of the same person. Kinwell never merges people by name.

| Level | Permitted actions |
| --- | --- |
| Family member | View and rename the profile linked to this invitation only |
| Viewer | View shared names, relationship labels and parent links between visible members |
| Editor | Viewer permissions plus changing names |
| Administrator | Editor permissions plus editing relationship labels except the owner's role |

Viewer, Editor and Administrator support **Selected family members** or **Entire family tree**, including future members. Medical record names, categories and notes require a separate opt-in. This includes future entries. Viewers can read them. Other non-private levels can also add entries and update names and notes. The grant excludes document references, profile dates, avatars, cause of death, wearable data and tasks. Free text can itself contain sensitive information. Use fictional records only. Only the owner controls access, parent assignments, profile creation and deletion. Set **Private** to revoke sharing without disconnecting.

Supabase checks the current grant on every shared read or write. Existing on-screen copies may remain visible until closed or refreshed. Writes increment the owner's version. Refresh a stale tree before editing. The owner-only kin_history table records permission updates and shared writes by actor, time and invitation. The local demo simulates access with browser storage and provides no security boundary or audit log.

Run `npm test` and `node tests/accounts.mjs` with the demo server. With `VITE_SUPABASE_URL=https://kinwell.invalid VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_test npx vite --port 5188`, run `node tests/email-import.mjs` for a mobile browser test using the migrations in a temporary PostgreSQL instance and mocked authentication. For rollback, revoke grants first by setting affected links to Private, then restore the previous client. Rolling back the client alone does not revoke server permissions. Keep the owner-only tree policies enabled.
