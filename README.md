# Metrix.Bar for Tinycast

Search your installed [Metrix.Bar](https://metrix.bar/) dashboards in [Tinycast](https://tinycast.dev/) on macOS. Open dashboard panels or settings, and add frequently used dashboards to Tinycast's root search as Quicklinks.

## Installation

Install and launch [Tinycast](https://tinycast.dev/) (macOS 26+ on Apple silicon) and [Metrix.Bar](https://metrix.bar/) on your Mac.

Before installing extensions in Tinycast, enable extension support in **Settings → Extensions → Enable extensions**.

### Install from GitHub (Recommended)

1. Open Tinycast **Settings → Extensions → Install → Install from GitHub**.
2. Enter `agili-app/metrix-bar-tinycast` and confirm.
3. Tinycast downloads the repository, builds the extension locally, and keeps only the built bundle.

> Installing from GitHub requires Node.js and a package manager (`pnpm`, Bun, Yarn, or `npm`) on your Mac. See [Tinycast's installing extensions guide](https://tinycast.dev/docs/extensions/installing/) for custom toolchain search paths.

### Add from a local build

If you prefer building locally:

```bash
pnpm install
pnpm run build
```

Then open Tinycast **Settings → Extensions → Install → Add from folder** and choose the generated `dist/` directory.

## Connect to Metrix.Bar

The extension fetches your installed dashboards from Metrix.Bar's local HTTP API. Configure the connection before your first use:

1. Launch Metrix.Bar and go to **Settings → Agent**.
2. Enable Local API, then copy the actual API base URL (**Local API URL**) and Bearer token (**API Token**) shown in the interface.
3. In Tinycast, run **Search Dashboards** and choose **Configure Extension** when prompted (or open **Settings → Extensions → Metrix.Bar**).
4. Enter your **Local API URL** and **API Token**.

Configuration notes:

- **URL format**: Only HTTP loopback base URLs are supported, using `127.0.0.1`, `localhost`, or `[::1]`. The example `http://127.0.0.1:6387` shows the format only; use the actual port displayed on your Agent settings page. Do not include subpaths such as `/v0/dashboards`, query parameters (`?`), usernames, or passwords.
- **Token storage**: The API token is stored in Tinycast's password preference field for this extension and is used solely for authenticating with the local API.

## Search and open dashboards

Run **Search Dashboards** in Tinycast to list all dashboards installed in your local Metrix.Bar. Type in the search bar to filter by title or instance ID. If a dashboard does not have a title, its instance ID is displayed instead.

Press `Return` to open a dashboard. The default action depends on whether the dashboard is enabled:

| Status                       | Press Return            | Action menu (`⌘K`)                                               |
| :--------------------------- | :---------------------- | :--------------------------------------------------------------- |
| Enabled                      | Open panel              | Open Dashboard Settings, Add to Tinycast Search, Copy Panel Link |
| Disabled (tagged `Disabled`) | Open dashboard settings | Open Dashboard Settings                                          |

Keyboard shortcuts and actions:

- `⌘R`: Manually refresh the dashboard list. The list does not poll automatically.
- `⌘⇧K`: Add the selected enabled dashboard to Tinycast Quicklinks so it can be opened from root search.
- `⌘⇧C`: Copy the selected enabled dashboard's panel link (`metrixbar://panel/<id>`).
- `⌘K`: Open the Tinycast action menu. Common actions include **Add All to Tinycast Search** (when 2 or more dashboards are enabled), **Refresh Dashboards**, **Open Metrix.Bar**, **Open Agent Settings**, and **Extension Preferences**. Common actions remain accessible even when connection fails or the list is empty.

## Open dashboards directly from root search

You can add enabled dashboards directly to Tinycast's root search via built-in Quicklinks:

1. Enable Quicklinks once in Tinycast **Settings → Quicklinks → Enable quicklinks** (off by default).
2. In **Search Dashboards**, either:
   - Select an enabled dashboard and press `⌘⇧K` (**Add to Tinycast Search**) to open Tinycast's prefilled Quicklink editor, or
   - Open `⌘K` and choose **Add All to Tinycast Search** to batch-import all enabled dashboards at once (Tinycast skips any Quicklinks you already saved).
3. Confirm Tinycast's deeplink prompt and save. Because Quicklinks enable **Show in root search** by default, saved dashboards appear directly in Tinycast's main search without querying Metrix.Bar's local API first.

You can also assign a command alias, global shortcut, or custom SF Symbol icon to **Search Dashboards** in Tinycast **Settings → Extensions → Metrix.Bar**.

> If a dashboard is later disabled, opening its saved Quicklink falls back to the dashboard's settings when supported by your Metrix.Bar version.

## Troubleshooting

When an error message appears or the list is empty, open the action menu (`⌘K`) to quickly open Metrix.Bar or relevant settings:

| Message                                                        | Common Cause                                                           | Resolution                                                                                                                                       |
| :------------------------------------------------------------- | :--------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Could Not Connect to Metrix.Bar** / **Connection Timed Out** | Metrix.Bar is not running, local API is disabled, or URL is incorrect. | Make sure Metrix.Bar is running, enable Local API in **Settings → Agent**, verify the port in **Local API URL** matches the app, and press `⌘R`. |
| **Check Connection Preferences**                               | API URL or token format is invalid.                                    | Open **Settings → Extensions → Metrix.Bar** and enter the HTTP base URL and token shown in Agent settings.                                       |
| **Authentication Failed**                                      | API token does not match or was reset.                                 | Copy the current token from **Settings → Agent** in Metrix.Bar and paste it into **API Token** in extension preferences.                         |
| **No Dashboards Installed**                                    | No dashboards are installed locally.                                   | Install a dashboard in Metrix.Bar, then press `⌘R` in Tinycast.                                                                                  |
| **No Matching Dashboards**                                     | No dashboards match the current search query.                          | Check for typos, search by title or instance ID, or clear the search query.                                                                      |

### Privacy and network access

Copied panel links and connection error messages never contain the API token. The dashboard list is retrieved from the local loopback API; when a dashboard uses a named icon or remote image, Tinycast requests the icon from Iconify or the corresponding image URL.

## License

[MIT License](https://github.com/agili-app/metrix-bar-tinycast/blob/main/LICENSE)

Copyright 2026 Agili
