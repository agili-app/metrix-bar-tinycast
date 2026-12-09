# Metrix.Bar for Tinycast

Control your local [Metrix.Bar](https://metrix.bar/) dashboards directly from [Tinycast](https://tinycast.dev/) on macOS. Search and launch dashboards in any presentation mode, refresh or toggle them without leaving the keyboard, browse dashboard registries, and inspect Plus Inboxes.

## Screenshots

|                Search Dashboards                |                Dashboard Details                |
| :---------------------------------------------: | :---------------------------------------------: |
| ![Search Dashboards](metadata/metrix-bar-1.png) | ![Dashboard Details](metadata/metrix-bar-2.png) |

|                Browse Registries                |                Plus Inbox Messages                |
| :---------------------------------------------: | :-----------------------------------------------: |
| ![Browse Registries](metadata/metrix-bar-3.png) | ![Plus Inbox Messages](metadata/metrix-bar-4.png) |

## Commands

- **Search Dashboards**: Search installed dashboards by local name, author title, custom group, category, or ID. Open panels, switch window modes, refresh, enable or disable, pin, rename, move across groups, inspect live errors and metadata, copy panel links, or add dashboards to Tinycast root search.
- **Refresh All Dashboards**: Trigger an immediate background refresh for all enabled dashboards without bringing Metrix.Bar to the foreground.
- **Browse Registries**: Explore Official, Awesome, and custom registries configured in Metrix.Bar, filter by registry, check installation and update status, refresh registry catalogs, and start confirmed installations.
- **Search Inboxes** _(Metrix.Bar Plus)_: Copy Plus Inbox email addresses or webhook URLs, pause or resume deliveries, and read recent messages and attachments.

## Installation

Install and launch [Tinycast](https://tinycast.dev/) (macOS 26+ on Apple silicon) and [Metrix.Bar](https://metrix.bar/) (v0.4.6 or newer) on your Mac.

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

The extension connects to Metrix.Bar's local HTTP API. Configure the connection once before first use:

1. Launch Metrix.Bar and go to **Settings → Agent**.
2. Enable Local API, then copy the actual **Local API URL** and Bearer **API Token** shown in the interface.
3. In Tinycast, run any Metrix.Bar command and choose **Configure Extension** (or open **Settings → Extensions → Metrix.Bar**).
4. Enter your **Local API URL** and **API Token**.

Configuration notes:

- **URL format**: Only HTTP loopback base URLs are supported (`127.0.0.1`, `localhost`, or `[::1]`). The example `http://127.0.0.1:6387` shows the format only; use the actual port displayed on your Agent settings page. Do not include subpaths, query parameters, usernames, or passwords.
- **Token storage**: The API token is stored in Tinycast's password preference field for this extension and is used solely to authenticate local API requests.

## Search and control dashboards

Run **Search Dashboards** in Tinycast to view your dashboards grouped by pinned items and custom sidebar groups. Use the filter dropdown (`⌘P`) to narrow by enabled, disabled, updates available, or custom group.

Press `Return` to act on a dashboard:

| Status                       | Press Return            | Key actions (`⌘K`)                                                                                                                                                                                                                                                                              |
| :--------------------------- | :---------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enabled                      | Open panel              | Open Dashboard Settings, Panel Actions (`Open in Window`, `Toggle Panel`, `Close Panel`, `Open in Full Screen`, `Launch Standalone App` on Plus), Refresh Dashboard, Show Details, Add to Tinycast Search, Copy Panel Link, Pin/Unpin, Manage Dashboard (`Rename…`, `Move to Group`, `Disable`) |
| Disabled (tagged `Disabled`) | Open dashboard settings | Enable Dashboard, Show Details, Pin/Unpin, Manage Dashboard (`Rename…`, `Move to Group`)                                                                                                                                                                                                        |

Keyboard shortcuts in **Search Dashboards**:

- `⌘R`: Reload the dashboard list.
- `⌘⇧R`: Queue an immediate refresh for the selected enabled dashboard.
- `⌘D`: Toggle the live details pane (status, errors, widget errors, version, group, updated time, and documentation).
- `⌘⇧K`: Add the selected enabled dashboard to Tinycast Quicklinks.
- `⌘⇧C`: Copy the selected enabled dashboard's panel link (`metrixbar://panel/<id>`).
- `⌘.`: Pin or unpin the selected dashboard in Metrix.Bar's sidebar.
- `⌘E`: Rename the selected dashboard instance locally.

Common actions (`⌘K`) remain available even when connection fails or the list is empty, including **Add All to Tinycast Search** (when 2 or more dashboards are enabled), **Refresh All Dashboards**, **Open Metrix.Bar**, **Open Metrix.Bar Settings** (Agent, Registries, Account, General), and **Extension Preferences**.

## Open dashboards directly from root search

You can add enabled dashboards to Tinycast's root search via built-in Quicklinks:

1. Enable Quicklinks once in Tinycast **Settings → Quicklinks → Enable quicklinks** (off by default).
2. In **Search Dashboards**, press `⌘⇧K` (**Add to Tinycast Search**) on an enabled dashboard, or choose **Add All to Tinycast Search** from `⌘K` to batch-import all enabled dashboards at once using their local display names.
3. Confirm Tinycast's deeplink prompt and save. Saved Quicklinks launch Metrix.Bar directly without querying the local API first.

## Browse registries & inspect Plus inboxes

- **Browse Registries**: Filter across Official, Awesome, and custom registries (`⌘P`), press `Return` to open Metrix.Bar's confirmation sheet to install a dashboard, open already-installed instances directly, copy install links (`⌘⇧C`), or refresh a registry's catalog (`⌘⇧R`).
- **Search Inboxes**: Browse Plus Inboxes, press `Return` to inspect recent email and webhook messages with live preview and full-screen view, copy email addresses or full webhook URLs (`⌘⇧C`), or pause and resume incoming delivery (`⌘⇧P`).

## Troubleshooting

| Message                                                        | Common Cause                                                                            | Resolution                                                                                                          |
| :------------------------------------------------------------- | :-------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Could Not Connect to Metrix.Bar** / **Connection Timed Out** | Metrix.Bar is not running, local API is disabled, or the URL port changed.              | Launch Metrix.Bar, enable Local API in **Settings → Agent**, verify **Local API URL**, and press `⌘R`.              |
| **Check Connection Preferences**                               | API URL or token format is invalid.                                                     | Open **Settings → Extensions → Metrix.Bar** and enter the HTTP loopback base URL and token shown in Agent settings. |
| **Authentication Failed**                                      | API token does not match or was reset.                                                  | Copy the current token from **Settings → Agent** in Metrix.Bar and paste it into **API Token**.                     |
| **Metrix.Bar Plus Required**                                   | Action requires Plus (for example, Plus Inboxes or exceeding the Free dashboard limit). | Choose **Open Account Settings** to review or activate Metrix.Bar Plus.                                             |
| **Action Unavailable**                                         | Dashboard has no panel, is disabled, or Standalone App mode is off.                     | Enable the dashboard or its standalone app entry in Metrix.Bar dashboard settings.                                  |
| **No Dashboards Installed**                                    | No dashboards are installed locally.                                                    | Use **Browse Registries** or open Metrix.Bar to install a dashboard, then press `⌘R`.                               |

### Privacy and network access

Copied panel links and error messages never include your API token. All control requests stay on your local loopback API; named icons and remote images are fetched from Iconify or their declared image URLs.

## License

[MIT License](https://github.com/agili-app/metrix-bar-tinycast/blob/main/LICENSE)

Copyright 2026 Agili
