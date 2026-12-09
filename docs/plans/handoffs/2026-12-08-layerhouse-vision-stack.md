# Handoff: Layerhouse vision credentials stack

Date: 2026-12-08. Repo: `edheltzel/layerhouse` (renamed from 3d-inventory). Main checkout: `/Users/ed/Developer/3d-inventory` (machine-local).

## State and merge queue

FOMO owns GitHub operations and spool swap. The handoff and tracker updates are local only. Ed approved the merge queue in FOMO's tab; it is finished. #45 and #44 are open drafts that need Ed's go to merge.

| Destination | Status | Next action |
| --- | --- | --- |
| feat/byok-openrouter | #35, #36 (7e334618), #37, #41 and #42 (f3d23a65) merged into the feature branch, not master | None. |
| master | Draft [#45](https://github.com/edheltzel/layerhouse/pull/45) opens feat/byok-openrouter at f3d23a65; not merged | Add UI screenshots and a device smoke test before marking ready. Merge only on Ed's go. |
| master | #38 merged as 8fd81aba; #40 as 22641aec; #43 as 278934d7 | None. |

- The app keeps personal API keys and optional OpenRouter sign-in. The browser demo remains login- and key-free (#33).
- Follow-up PRs should retain a `Risk:` line. Check local worktree state before branching or staging; the main checkout is shared and has uncommitted work.
- Waiting on Ed: test PWA install on a real phone, upload the GitHub social preview from an authenticated admin browser, and decide whether to submit the OpenAI "Sign in with ChatGPT" interest form (#32).

## Spool swap

Draft [#44](https://github.com/edheltzel/layerhouse/pull/44), owned by FOMO. Replacing a mounted spool should show which spool will move to put-away staging before save. It includes an explicit, confirmed delete option for an empty replaced spool. Independent review passed at f71bb10 (52 tests plus typecheck). It stays a draft and the task stays open until it merges.

Proof still needed: at 390px, pick an occupied printer, verify the notice names the replaced spool, save, then verify only the new spool remains mounted and the replaced spool is in staging. Verify the empty-spool delete option requires confirmation and does not remove a spool on cancel.

## Subscription routes (researched 2026-12-08)

- ChatGPT: Sign in with ChatGPT lets Go, Plus, Pro and Business users power app AI with their plan. Open-source or self-hosted single-user installs can use the open-source flow (dynamic client registration, no client secret). A hosted or paid Layerhouse needs the partner interest form. Its terms require tokens stored locally under user control, requests from a runtime only that user controls, no charge for plan use, and no sharing across users. Ed picks the route (id:siwc-interest).
- Claude: Anthropic still forbids Claude.ai login in third-party apps (code.claude.com legal and compliance page). Since 2026-10-07, Max, Ultra and Team plans include monthly API credits claimed into a linked Claude Console organization. A key from that organization in the Anthropic key field uses those credits. Athena is adding a README note in #45 (id:claude-plan-vision).
- GitHub social preview: uploaded through Yab on 2026-12-08; usesCustomOpenGraphImage is true.

## Links

- `docs/research/subscription-login.md`: why OpenRouter OAuth is the only real subscription path; Claude and ChatGPT sign-in are not open to third parties.
- `src/worker/visionRoutes.ts`, `src/tests/visionCredentials.test.ts` (on `feat/byok-openrouter`): credential routes and tests.
- `docs/plans/regroups/2026-12-08-regroup-3d-inventory.md`: status at handoff.
- `DESIGN.md`, `docs/components-api.md`: design system and component library.

## todo.txt

- Done on the feature branch only: id:vision-key-redirect-test (#35), id:vision-usage-write (#36), id:vision-callback-value (#37), id:vision-oauth-claim (#41), id:vision-server-auth (#42). Done on master: id:open-graph-previews (#38), id:readme-banner-logo (#40), kit theme roles (#43).
- Open: id:vision-byok (draft #45, needs screenshots and device smoke), id:printer-spool-swap (draft #44).
- Ed follow-ups: PWA phone check (#18), `id:github-social-preview`, ChatGPT interest form (#32).

## Orchestration status (2026-12-08)

Run `orun-1-a13f1d1a` (graph `.empryo/orchestrations/layerhouse-priorities-2.json`) opened #41, #42 and #43. After Ed approved the merge queue, its land node stopped after #37 and #41. The spool node opened draft #44; run `orun-2-d057a4ec` tracks the follow-up. Run orun-4-eee92d0c merged #36 and #42 and opened draft #45.
