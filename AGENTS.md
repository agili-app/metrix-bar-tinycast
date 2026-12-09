# AGENTS.md

## Project Purpose and Current State

- This project is a [Tinycast](https://tinycast.dev/) extension for searching, controlling, and refreshing local [Metrix.Bar](https://metrix.bar/) dashboards, browsing registries, and inspecting Plus Inboxes on macOS.
- Tinycast runs Raycast-compatible extension manifests and built command bundles natively in JavaScriptCore + SwiftUI without Node.js or Electron.
- Dashboards run in the local native Metrix.Bar app (targeting Metrix.Bar v0.4.6+ OpenAPI without legacy schema fallbacks). Verify how to open or control a dashboard before implementing an integration.
- Entry points:
  - `src/search-dashboards.tsx`: list, filter, group, inspect (`GET /v0/dashboards/:id`), control panels (`POST /v0/dashboards/:id/panel`), refresh, enable/disable, pin, rename, move groups, copy panel links, and create single/batch Tinycast Quicklinks.
  - `src/refresh-all-dashboards.ts`: `no-view` command refreshing all enabled dashboards via `POST /v0/dashboards/:id/refresh` with HUD feedback.
  - `src/browse-registries.tsx`: browse `GET /v0/registries?include_entries=true`, refresh catalogs (`POST /v0/registries/:id/refresh`), and start confirmed installs via `metrixbar://install/<id>[?registry=<slug>]`.
  - `src/search-inboxes.tsx`: Plus Inbox viewer (`GET /v0/inboxes`, `GET /v0/inboxes/:id`, `PATCH /v0/inboxes/:id`, `GET /v0/inboxes/:id/messages`, `GET /v0/inboxes/:id/messages/:seq?format=parsed`).
- Use English for project documentation, user-facing text, issues, and pull requests. Write this file, `README.md`, and `CHANGELOG.md` in English.

## Architecture and Module Layout

- `src/lib/metrix/`: local API client split by responsibility:
  - `schemas.ts`: single-source-of-truth `zod` schemas and `z.infer` domain types (`Dashboard`, `DashboardDetail`, `PanelState`, `AppInfo`, `GroupSummary`, `RegistrySummary`, `InboxSummary`, `InboxDetail`, `InboxMessage`, `InboxParsedMessage`).
  - `errors.ts`: `MetrixError`, `ConnectionErrorKind`, and table-driven RFC 9457 status/code mapping.
  - `transport.ts`: Tinycast-safe standard `fetch` transport with `redirect: "manual"`, `matchesEndpoint` verification, and `raceAbort` workaround for Tinycast's `URLSession` bridge.
  - `index.ts`: typed API endpoint helpers (`requestJSON` + `safeParse`) and public barrel exports.
- `src/lib/view-state.ts`: explicit discriminated-union state machines (`AsyncListStatus` and `DetailLoadState<T>`), `resolveListStatus`, `resolveDetailState` (guards against cross-item stale `usePromise` data during selection switches), `getEmptyView`, and `safeErrorMessage`. Keep zero runtime `@raycast/api` imports so unit tests run directly without mocks.
- `src/lib/presenters.ts`: pure presentation and grouping helpers (`filterAndGroupDashboards`, `dashboardSubtitle`, `dashboardKeywords`, `uniqueKeywords`, `formatDashboardDetailMarkdown`, `formatInboxMessageMarkdown`, `formatInboxMessageDetailMarkdown`, `formatTimestamp`, `formatBytes` via `pretty-bytes`).
- `src/lib/deeplinks.ts`: Metrix.Bar URL scheme builders (`dashboardURL`, `dashboardPanelURL`, `dashboardSettingsURL`, `registryInstallURL`, `isDashboardID`, `isSafeExternalURL`).
- `src/lib/tinycast-quicklinks.ts`: Tinycast-specific single/batch Quicklink deeplink builders (using `es-toolkit` `countBy` for case-insensitive deduplication, enforcing Tinycast's 64 KiB context limit) and `/usr/bin/open` launcher.
- `src/lib/dashboard-icons.ts`: Iconify name resolution, `zod`-validated batch icon fetching (`es-toolkit` `groupBy`/`chunk`/`uniq`), and SVG `viewBox` padding (`INLINE_SVG_SCALE = 0.7`, `64×64` px).
- `src/hooks/`: `use-metrix-query.ts` (shared abortable `usePromise` wrapper with silent `onError`) and `use-inline-icons.ts` (`Cache`-backed Iconify hook + `dashboardListIcon`).
- `src/components/`: `settings-actions.tsx` (`SettingsActions`, `MetrixEmptyView`, `showMetrixErrorToast`, `runMetrixAction`), `dashboard-actions.tsx`, `dashboard-detail-pane.tsx`, `dashboard-forms.tsx`, `inbox-messages.tsx`.
- Runtime dependencies beyond Raycast packages (`zod`, `es-toolkit`, `pretty-bytes`) are pure JS/TS with zero transitive dependencies, no Node built-ins, and no install scripts (`--ignore-scripts` and JavaScriptCore compatible).

## Toolchain

- Use Vite+, Node.js 24.22.2, and pnpm 12. Node version is recorded in `.node-version`, and dependencies install from the official npm registry configured in `.npmrc`.
- Use the Raycast CLI (`ray build`) bundled with `@raycast/api` to compile extension bundles into `dist/` and generate `raycast-env.d.ts`. Tinycast's **Install from GitHub** detects `node_modules/.bin/ray` and runs `ray build -e dist -o <output> --non-interactive` directly.
- Vite+ handles formatting (`vp fmt` / Oxfmt with `printWidth: 120` and `sortImports`), linting and type-aware checks (`vp check` / Oxlint with `react`, `promise`, `import`, `vitest`, `correctness: "error"`, `import/no-cycle`, `typescript/return-await`, `typeAware`, `typeCheck`, `denyWarnings`, `reportUnusedDisableDirectives`), and tests (`vp test --run`). Do not add ESLint, Prettier, or standalone Vitest.
- Vite+'s built-in `vp build` does not run the `build` script in `package.json`. Use `pnpm run build` or `vp run build` to invoke `ray build`.
- Do not set a `packageManager` field in `package.json`. Tinycast's **Install from GitHub** auto-detects `pnpm → Bun → Yarn → npm` and runs `<pm> install --ignore-scripts`; pinning a single manager breaks users who install with another package manager.
- Keep `allowBuilds: { esbuild: false }` in `pnpm-workspace.yaml` so local installs match Tinycast's `--ignore-scripts` behavior and never run dependency lifecycle scripts.
- Keep `README.md` focused on end-user features, GitHub installation, preferences, shortcuts, and troubleshooting; keep local build and development instructions here in `AGENTS.md`.

## Common Commands

- `pnpm install`: install dependencies from `pnpm-lock.yaml`.
- `pnpm run build`: build the extension into `dist/` and run Raycast's TypeScript and manifest checks. To test locally in Tinycast, open **Settings → Extensions → Install → Add from folder** and select `dist/`.
- `vp check` / `pnpm run check`: run Oxfmt check, Oxlint, and type-aware checks.
- `vp fmt` / `pnpm run format`: format files with Oxfmt.
- `pnpm run typecheck`: run `tsc --noEmit` independently.
- `vp test --run` / `pnpm test`: run all behavior tests. Use `vp test --run test/metrix.test.ts` for a single test file.

## Validation Requirements

- CI is configured in `.github/workflows/check.yml`. Update it when installation steps, command entry points, or check commands change.
- After changing extension code or configuration, run `pnpm run build`, `vp check`, `pnpm run typecheck`, and `vp test --run`.
- Verify that Tinycast's **Install from GitHub** flow succeeds under both `pnpm install --ignore-scripts` and `npm install --ignore-scripts` followed by `node_modules/.bin/ray build -e dist -o <out> --non-interactive`, and that none of the built command bundles reference unsupported Node built-ins (`stream/consumers`, `node:http`, `node:net`, `node:tls`).
- Test the built `dist/` bundle in Tinycast on macOS (via **Settings → Extensions → Install → Add from folder**) and confirm that all four commands work end-to-end. If desktop testing is unavailable, explicitly record what remains unverified.
- Local API integration tests must cover dashboards, detail snapshots, panel control, refresh, enable/disable, metadata patching, groups, registries, Plus inboxes/messages, RFC 9457 error mapping, redirects, aborts/timeouts, and malformed responses using simulated local servers; never put real tokens in test fixtures.

## Tinycast Runtime and Metrix.Bar Integration

- Tinycast executes bundles in JavaScriptCore with a partial Node shim layer. Do not import unsupported Node modules (such as `node:stream/consumers`, `net`, or `tls`) and avoid `node:http` (its Tinycast shim ignores `AbortSignal`).
- Use standard `fetch` in `src/lib/metrix/transport.ts` for Metrix.Bar's local API. Race `fetch` and `response.text()` against `AbortSignal` events because Tinycast's `fetch` bridge only checks `signal.aborted` before and after the native `URLSession` call. Pass `redirect: "manual"` and also verify that `response.url` matches the loopback endpoint.
- Do not use `@raycast/api` surfaces that Tinycast does not implement, including `Action.CreateQuicklink`, `Action.CreateSnippet`, `Action.ToggleQuickLook`, `AI`, `tools/`, `BrowserExtension`, and `WindowManagement`.
- Do not call `Action.Open` or `open()` with `tinycast://command/...` URLs; Tinycast intercepts `tinycast://` and `raycast://` links from extensions unless they target an installed extension command. To launch Tinycast's documented `tinycast://command/create-quicklink` flow (single or batch Quicklink import), invoke `/usr/bin/open` via `node:child_process` (`execFile`) in `src/lib/tinycast-quicklinks.ts`, validate the 64 KiB `context` byte limit, and let Tinycast handle its own Quicklinks toggle and deeplink consent prompt.
- Tinycast fits remote icon URLs to `0.76` of the 26pt row icon box (~19.8pt), whereas inline `data:image/svg+xml` icons render unscaled and native SF symbols render at `0.62` (~16pt). Batch-fetch named Iconify icons via `https://api.iconify.design/<prefix>.json?icons=...`, cache the raw SVGs in `@raycast/api`'s `Cache` (with remote URL fallback on cache miss), and pad inline SVG `viewBox` dimensions at render time (`scale = 0.7`, explicit `64×64` pixels) so dashboard and registry icons visually match Tinycast's native row symbols.
- Obtain the local API address and Bearer token from Metrix.Bar's Agent settings page. Port `6387` in documentation is an example only; never hardcode it.
- `GET /v0/dashboards` returns `SummaryView` items with required `id`, `dashboard_id`, `name`, `enabled`, `pinned`, `status`, and `protocol_version`. Display `name` first (falling back to `title` then `id`). Route primary actions using `enabled`, not `status`.
- Parse RFC 9457 `application/problem+json` `code` values via strict allowlist/pattern checks and display fixed diagnostic messages only; never surface raw response details, non-`MetrixError` internal messages, tokens, or inbox webhook secrets in UI copy or logs.
- Use instance IDs from the local API, encoded as a single path segment with `encodeURIComponent`. Do not substitute remote catalog IDs for installed instance routes; use `metrixbar://install/<slug>[?registry=<registry>]` only for confirmed registry installs.
- The local API accepts only loopback access (`127.0.0.1`, `localhost`, `[::1]` over HTTP). All endpoints except `GET /v0/health` require Bearer authentication, and requests with an `Origin` header are rejected.
- Store the token in a `password` preference with a placeholder and read preferences via `getPreferenceValues<Preferences>()`. Never read Metrix.Bar's private config files or include tokens in logs or error messages.
- Keep `pnpm-lock.yaml` and do not commit `node_modules/`, `dist/`, `raycast-env.d.ts`, or tool caches (excluded via `.gitignore`).

## Official References

- Tinycast: [Extensions](https://tinycast.dev/docs/extensions/), [Installing](https://tinycast.dev/docs/extensions/installing/), [Compatibility](https://tinycast.dev/docs/extensions/compatibility/), [Configuring](https://tinycast.dev/docs/extensions/customising/), [Quicklinks](https://tinycast.dev/docs/launcher/quicklinks/).
- Raycast API (manifest & component contract): [Manifest](https://developers.raycast.com/information/manifest), [API Reference](https://developers.raycast.com/api-reference).
- Vite+: [Environment Management](https://viteplus.dev/guide/env), [Task Execution and Built-in Commands](https://viteplus.dev/guide/run).
- Metrix.Bar: [Documentation Index](https://metrix.bar/llms.txt), [Local API](https://metrix.bar/docs/local-api.md), [URL Schemes](https://metrix.bar/docs/url-schemes.md), [Registries and External Links](https://metrix.bar/docs/registries.md), [OpenAPI](https://metrix.bar/openapi.json).
