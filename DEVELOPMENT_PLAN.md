# Kinwell development plan

## Milestone 1 — local family history demo

The checkout did not include FIRST_TASK.md, AGENTS.md or either Family_Health_App spec. Scope follows the first-milestone request in chat. Reconcile with those documents when available.

Implemented in src/health

- Three fictional generations with local portraits, interactive Vue Flow cards, parent links, automatic generation layout, zoom, pan and fit.
- Member creation, editable profiles and five history categories. Search by member or condition, view personal records, add, edit and delete records. Condition intake branches on whether age at first record is known.
- Personal preventive checklist and exact-name matching across profiles. No medical recommendations, diagnoses or genetic risk scoring.
- Pinia state with Zod validation, browser persistence, responsive Vue Router views and browser checks.

## Milestone 2 — family relationships and data quality

- Allow parent edits with cycle validation, multiple households, guardians, adoption, approximate dates and unknown status. Add undo and conflict handling. The current layout assumes parents are added before children.
- Separate structured questionnaire answers from display notes. Add terminology, provenance and clinician-reviewed content. Audit keyboard navigation, touch targets and screen reader behavior.

## Milestone 3 — authorized storage

- Extract the store's read and save functions into an asynchronous repository. Add Node TypeScript REST endpoints, versioned contracts, Supabase Auth and PostgreSQL migrations with per-member consent and row policies.
- Review identity, delegation, encryption, retention, deletion and audit trails before enabling provider access, document uploads or genetic testing records. Test tenant boundaries and restore procedures with synthetic data.

## Milestone 4 — optional adapters

- Add scoped, revocable Apple Health and wearable adapters, mapping source, units and timestamps to observations.
- Validate FHIR profiles and exchange consent before exchange. Isolate MCP tools behind explicit authorization and use source-linked, human-reviewed AI summaries. Keep all integrations off by default.

## Account linking update

Implemented opt-in Supabase Auth, private versioned trees and verified-email invitations with explicit acceptance and revocation. Browser simulation and embedded PostgreSQL tests cover the main flows. Live confirmation email delivery and cross-device validation require a configured project. Automated invitation delivery, fine-grained medical record sharing, shared family graphs and consent auditing remain future work.

## Email confirmation

Implemented expired-link guidance and confirmation resend. Live email delivery and account setup still need verification.

## Health app autosave

Completed validated form autosave, layout persistence, sequential versioned saves, failure feedback and retry tests. Future work includes interactive conflict resolution.

## Profile pictures

Implemented illustrated avatars, photo thumbnails, reset and persistence tests. Consider private object storage for larger trees.
