# AGENTS.md

## Project Purpose and Current State

- This project is a [Tinycast](https://tinycast.dev/) extension for quickly opening [Metrix.Bar](https://metrix.bar/) dashboards on macOS.
- Tinycast runs Raycast-compatible extension manifests and built command bundles natively in JavaScriptCore + SwiftUI without Node.js or Electron.
- Dashboards run in the local native Metrix.Bar app. Verify how to open a dashboard before implementing an integration; opening the website homepage does not complete dashboard integration.
- The extension entry point is `src/search-dashboards.tsx`, rendered with `@raycast/api` list components. See `README.md` for installation and setup.
- Use English for project documentation, user-facing text, issues, and pull requests. Write this file, `README.md`, and `CHANGELOG.md` in English.

## Toolchain

- Use Vite+, Node.js 24.22.2, and pnpm 12. Node version is recorded in `.node-version`, and dependencies install from the official npm registry configured in `.npmrc`.
- Use the Raycast CLI (`ray build`) bundled with `@raycast/api` to compile extension bundles into `dist/` and generate `raycast-env.d.ts`. Tinycast's **Install from GitHub** detects `node_modules/.bin/ray` and runs `ray build -e dist -o <output> --non-interactive` directly.
- Vite+ handles formatting (`vp fmt` / Oxfmt), linting and type-aware checks (`vp check` / Oxlint), and tests (`vp test --run`). Do not add ESLint, Prettier, or standalone Vitest.
- Vite+'s built-in `vp build` does not run the `build` script in `package.json`. Use `pnpm run build` or `vp run build` to invoke `ray build`.
- Do not set a `packageManager` field in `package.json`. Tinycast's **Install from GitHub** auto-detects `pnpm → Bun → Yarn → npm` and runs `<pm> install --ignore-scripts`; pinning a single manager breaks users who install with another package manager.
- Keep `allowBuilds: { esbuild: false }` in `pnpm-workspace.yaml` so local installs match Tinycast's `--ignore-scripts` behavior and never run dependency lifecycle scripts.

## Common Commands

- `pnpm install`: install dependencies from `pnpm-lock.yaml`.
- `pnpm run build`: build the extension into `dist/` and run Raycast's TypeScript and manifest checks.
- `vp check`: run Oxfmt check, Oxlint (with `typeAware`, `typeCheck`, and `denyWarnings`), and type checks.
- `vp fmt`: format files with Oxfmt.
- `pnpm run typecheck`: run `tsc --noEmit` independently.
- `vp test --run`: run all behavior tests. Use `vp test --run test/metrix.test.ts` for a single test file.

## Validation Requirements

- CI is configured in `.github/workflows/check.yml`. Update it when installation steps or check commands change.
- After changing extension code or configuration, run `pnpm run build`, `vp check`, `pnpm run typecheck`, and `vp test --run`.
- Verify that Tinycast's **Install from GitHub** flow succeeds under both `pnpm install --ignore-scripts` and `npm install --ignore-scripts` followed by `node_modules/.bin/ray build -e dist -o <out> --non-interactive`, and that the bundle does not reference unsupported Node built-ins.
- Test the built `dist/` bundle in Tinycast on macOS (via **Settings → Extensions → Install → Add from folder**) and confirm that searching, refreshing, copying panel links, and opening dashboards work end-to-end. If desktop testing is unavailable, explicitly record what remains unverified.
- Local API integration tests must cover the dashboard list and selected item, the app not running, an incorrect address or token, redirects, aborts/timeouts, and no installed dashboards. Test request logic with simulated local servers; never put real tokens in test fixtures.

## Tinycast Runtime and Metrix.Bar Integration

- Tinycast executes bundles in JavaScriptCore with a partial Node shim layer. Do not import unsupported Node modules (such as `node:stream/consumers`, `net`, or `tls`) and avoid `node:http` (its Tinycast shim ignores `AbortSignal`).
- Use standard `fetch` for Metrix.Bar's local API. Race `fetch` and `response.text()` against `AbortSignal` events because Tinycast's `fetch` bridge only checks `signal.aborted` before and after the native `URLSession` call. Pass `redirect: "manual"` and also verify that `response.url` matches the loopback endpoint.
- Do not use `@raycast/api` surfaces that Tinycast does not implement, including `Action.CreateQuicklink`, `Action.CreateSnippet`, `Action.ToggleQuickLook`, `AI`, `BrowserExtension`, and `WindowManagement`.
- Do not call `Action.Open` or `open()` with `tinycast://command/...` URLs; Tinycast intercepts `tinycast://` and `raycast://` links from extensions unless they target an installed extension command. To launch Tinycast's documented `tinycast://command/create-quicklink` flow (single or batch Quicklink import), invoke `/usr/bin/open` via `node:child_process` (`execFile`), validate the 64 KiB `context` byte limit, and let Tinycast handle its own Quicklinks toggle and deeplink consent prompt.
- Tinycast fits remote icon URLs to `0.76` of the 26pt row icon box (~19.8pt), whereas inline `data:image/svg+xml` icons render unscaled and native SF symbols render at `0.62` (~16pt). Batch-fetch named Iconify icons via `https://api.iconify.design/<prefix>.json?icons=...`, cache the raw SVGs in `@raycast/api`'s `Cache` (with remote URL fallback on cache miss), and pad inline SVG `viewBox` dimensions at render time (`scale = 0.7`, explicit `64×64` pixels) so dashboard icons visually match Tinycast's native row symbols.
- Obtain the local API address and Bearer token from Metrix.Bar's Agent settings page. Port `6387` in documentation is an example only; never hardcode it.
- `GET /v0/dashboards` lists dashboards. `title` is optional; fall back to the instance ID for display. Route actions using `enabled`, not `status`. For enabled dashboards, open `metrixbar://panel/<instanceID>`, offer **Add to Tinycast Search** (`tinycast://command/create-quicklink`), and offer **Copy Panel Link** (`Action.CopyToClipboard`). When 2 or more dashboards are enabled, also offer **Add All to Tinycast Search** (disambiguating duplicate titles with the instance ID). For disabled dashboards, open `metrixbar://open/<instanceID>` and do not offer Quicklink creation or panel link copying.
- Use instance IDs from the local API, encoded as a single path segment with `encodeURIComponent`. Do not substitute remote catalog IDs.
- The local API accepts only loopback access (`127.0.0.1`, `localhost`, `[::1]` over HTTP). All endpoints except `GET /v0/health` require Bearer authentication, and requests with an `Origin` header are rejected.
- Store the token in a `password` preference with a placeholder and read preferences via `getPreferenceValues<Preferences>()`. Never read Metrix.Bar's private config files or include tokens in logs or error messages.
- Keep `pnpm-lock.yaml` and do not commit `node_modules/`, `dist/`, `raycast-env.d.ts`, or tool caches (excluded via `.gitignore`).

## Official References

- Tinycast: [Extensions](https://tinycast.dev/docs/extensions/), [Installing](https://tinycast.dev/docs/extensions/installing/), [Compatibility](https://tinycast.dev/docs/extensions/compatibility/), [Configuring](https://tinycast.dev/docs/extensions/customising/), [Quicklinks](https://tinycast.dev/docs/launcher/quicklinks/).
- Raycast API (manifest & component contract): [Manifest](https://developers.raycast.com/information/manifest), [API Reference](https://developers.raycast.com/api-reference).
- Vite+: [Environment Management](https://viteplus.dev/guide/env), [Task Execution and Built-in Commands](https://viteplus.dev/guide/run).
- Metrix.Bar: [Documentation Index](https://metrix.bar/llms.txt), [Local API](https://metrix.bar/docs/local-api.md), [Registries and External Links](https://metrix.bar/docs/registries.md), [OpenAPI](https://metrix.bar/openapi.json).
