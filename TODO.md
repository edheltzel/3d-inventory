Mirror of `todo.txt` (source of truth, managed with `tuxedo`). Synced 2026-12-08.

## Open

- [x] Review and land app and demo Open Graph previews +3d-inventory id:open-graph-previews pr:https://github.com/edheltzel/layerhouse/pull/38
- [x] Document the Claude route for vision: Max/Ultra/Team monthly API credits via a linked Claude Console org key in the existing Anthropic key field, since Anthropic still forbids Claude.ai login in third-party apps +3d-inventory id:claude-plan-vision pr:https://github.com/edheltzel/layerhouse/pull/45 README note reviewed, done when #45 merges
- [x] Upload docs/social-card.png to GitHub Social preview in repo Settings, no gh or API route exists and the agent browser cannot upload files +3d-inventory id:github-social-preview @waiting on Ed, about 1 minute in github.com/edheltzel/layerhouse/settings report:usesCustomOpenGraphImage=true via Yab upload
- [x] Move the loaded spool to a put-away staging location when another spool is set on that printer, warn before saving and allow confirmed deletion of an empty replaced spool +3d-inventory id:printer-spool-swap note:docs/plans/handoffs/2026-12-08-layerhouse-vision-stack.md pr:https://github.com/edheltzel/layerhouse/pull/44 merged:5b3ece5
- [x] Move kit literal colors (bg-white, text-white, zinc-300, sonner theme=light) onto roles before a dark skin, see docs/components-api.md improvements 1-3 +3d-inventory pr:https://github.com/edheltzel/layerhouse/pull/43
- [x] Use the Solid Stamp logo in the README banner +3d-inventory id:readme-banner-logo pr:https://github.com/edheltzel/layerhouse/pull/40

- [x] Pilot workshop design tokens and accessible dialogs +3d-inventory id:workshop-foundations
- [x] Add workshop routes and contextual actions +3d-inventory id:workshop-navigation
- [x] Simplify spool intake and improve inventory tracking +3d-inventory id:workshop-inventory-flow
- [x] Show location contents and printer filament status +3d-inventory id:workshop-location-printer-flow
- [x] Verify workshop MVP with a novice walkthrough +3d-inventory id:workshop-release-review
- [x] Add per-user vision credentials in reviewed follow-up PRs after #34 closed +3d-inventory id:vision-byok pr:https://github.com/edheltzel/layerhouse/pull/45 merged 98ea736
- [x] High: Accept only known vision callback outcomes to prevent app crashes +3d-inventory id:vision-callback-value pr:https://github.com/edheltzel/layerhouse/pull/37 merged into feat/byok-openrouter, not master
- [x] Low: Test that API key validation rejects provider redirects without saving the key +3d-inventory id:vision-key-redirect-test pr:https://github.com/edheltzel/layerhouse/pull/35 merged into feat/byok-openrouter, not master
- [x] Medium: Align server vision availability and authentication without weakening personal key access +3d-inventory id:vision-server-auth pr:https://github.com/edheltzel/layerhouse/pull/42 merged into feat/byok-openrouter, not master
- [x] Medium: Claim each OpenRouter callback atomically before exchanging the code id:vision-oauth-claim +3d-inventory due:2026-12-07 pr:https://github.com/edheltzel/layerhouse/pull/41 merged into feat/byok-openrouter, not master
- [x] Medium: Preserve photo results when writing usage metadata fails +3d-inventory id:vision-usage-write pr:https://github.com/edheltzel/layerhouse/pull/36 merged into feat/byok-openrouter, not master
- [x] Medium: Show unreadable saved keys as inactive after encryption secret rotation +3d-inventory id:vision-kek-status pr:https://github.com/edheltzel/layerhouse/pull/39 merged into PR #36, not master
- [x] Build public browser-only demo without login or API keys +3d-inventory id:browser-only-demo pr:https://github.com/edheltzel/layerhouse/pull/33
- [ ] Future: use ChatGPT and Claude subscriptions for vision (OpenAI Sign in with ChatGPT form or open-source flow; Claude plan credits) +3d-inventory id:siwc-interest @someday skipped for now by Ed
- [x] Ship the Solid Stamp logo in the app: favicon, PWA and touch icons, header mark +3d-inventory id:app-logo @Apollo pr:https://github.com/edheltzel/layerhouse/pull/46
- [x] Spool row: undo after -50g, and tapping the swatch or name opens the editor +3d-inventory id:spool-row-ux @Hermes pr:https://github.com/edheltzel/layerhouse/pull/47 merged:1caae13

## Done

- [x] Package the selected Layerhouse Solid Stamp logo +3d-inventory id:solid-stamp-kit report:docs/brand/logo/solid-stamp/README.md

- [x] Refine Layerhouse Concept E without a check mark +3d-inventory id:logo-round-4 report:docs/brand/logo/round-4/stamp-studies.png

- [x] Create five Layerhouse logo concepts +3d-inventory id:logo-round-3 report:docs/brand/logo/round-3/presentation.png

- [x] Refine workshop palette and inventory hierarchy +3d-inventory id:stockroom-visual-polish
- [x] Restyle the app in the Corbel mono look +3d-inventory id:corbel-restyle

- [x] User-defined locations, 2 to 6 levels, with an accordion tree and a location QR +3d-inventory
- [x] Open Filament Database barcode lookup, opt-in, GTIN index cached one day +3d-inventory
- [x] Scan a manufacturer spool barcode (UPC, EAN, GTIN) +3d-inventory
- [x] Column-mapped list import for spools +3d-inventory
- [x] One-month location validity nudge +3d-inventory
- [x] Docs agree: mobile-first, app is built +3d-inventory
- [x] Open a prefilled spool form from a storage location QR +3d-inventory
- [x] Rename storage locations from the location tree +3d-inventory
- [x] Choose when the Open Filament Database index refreshes +3d-inventory
- [x] Make standalone storage locations available to spools +3d-inventory
- [x] Redesign workshop navigation and manage locations from the spool editor +3d-inventory
