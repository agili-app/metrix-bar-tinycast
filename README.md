# Metrix.Bar for Tinycast

Control your [Metrix.Bar](https://metrix.bar/) dashboards directly from [Tinycast](https://tinycast.dev/) on macOS. Find and open dashboards in any window mode, refresh or organize them without leaving the keyboard, discover new dashboards from registries, and inspect Plus Inboxes.

## Screenshots

|                Search Dashboards                |                Dashboard Details                |
| :---------------------------------------------: | :---------------------------------------------: |
| ![Search Dashboards](metadata/metrix-bar-1.png) | ![Dashboard Details](metadata/metrix-bar-2.png) |

|                Browse Registries                |                Plus Inbox Messages                |
| :---------------------------------------------: | :-----------------------------------------------: |
| ![Browse Registries](metadata/metrix-bar-3.png) | ![Plus Inbox Messages](metadata/metrix-bar-4.png) |

## What You Can Do

- **Search Dashboards**: Find installed dashboards by display name, author title, custom group, category, or ID. Open panels in place, in a window, full screen, or as a standalone Plus app; refresh, enable or disable, pin, rename, move across groups, inspect live status and documentation, copy panel links, or add dashboards to Tinycast root search.
- **Refresh All Dashboards**: Refresh every enabled dashboard in the background with quick HUD feedback and without switching focus to Metrix.Bar.
- **Browse Registries**: Explore Official, Awesome, and custom registries configured in Metrix.Bar, filter by registry, check install or update status, refresh catalogs, and start confirmed installations.
- **Search Inboxes** _(Metrix.Bar Plus)_: Copy Plus Inbox email addresses or webhook URLs, pause or resume incoming deliveries, and read recent email or webhook messages and attachment details.

## Requirements & Installation

Install and launch [Tinycast](https://tinycast.dev/) (macOS 26+ on Apple silicon) and [Metrix.Bar](https://metrix.bar/) (v0.4.6 or newer) on your Mac.

Before installing extensions in Tinycast, turn on **Settings → Extensions → Enable extensions**.

### Install from GitHub

1. Open Tinycast **Settings → Extensions → Install → Install from GitHub**.
2. Enter `agili-app/metrix-bar-tinycast` and confirm.
3. Tinycast downloads and installs the extension automatically.

> Installing from GitHub requires Node.js and a package manager (`pnpm`, Bun, Yarn, or `npm`) on your Mac. See [Tinycast's installing extensions guide](https://tinycast.dev/docs/extensions/installing/) for setup details.

## Connect to Metrix.Bar

Configure the connection once before first use:

1. Open Metrix.Bar and go to **Settings → Agent**.
2. Turn on **Local API**, then copy your **Local API URL** and **API Token**.
3. Run any Metrix.Bar command in Tinycast and choose **Configure Extension** (or open **Settings → Extensions → Metrix.Bar**).
4. Paste your **Local API URL** and **API Token**.

Notes:

- **Local API URL**: Enter the exact local HTTP address shown on your Agent settings page (`http://127.0.0.1:<port>`, `http://localhost:<port>`, or `http://[::1]:<port>`). Do not add a path, query string, username, or password.
- **API Token**: Stored in Tinycast's password preference field for this extension and used only to authenticate requests to Metrix.Bar on your Mac.

## Search & Control Dashboards

Run **Search Dashboards** to view dashboards grouped into Pinned items and your custom sidebar groups. Press `⌘P` to filter by **All Dashboards**, **Enabled**, **Disabled**, **Updates Available**, or any sidebar group.

Press `Return` to act on the selected dashboard:

| Dashboard State              | Press Return            | Key Actions (`⌘K`)                                                                                                                                                                                                                                                                              |
| :--------------------------- | :---------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enabled                      | Open panel              | Open Dashboard Settings, Panel Actions (`Open in Window`, `Toggle Panel`, `Close Panel`, `Open in Full Screen`, `Launch Standalone App` on Plus), Refresh Dashboard, Show Details, Add to Tinycast Search, Copy Panel Link, Pin/Unpin, Manage Dashboard (`Rename…`, `Move to Group`, `Disable`) |
| Disabled (tagged `Disabled`) | Open dashboard settings | Show Details, Enable Dashboard, Pin/Unpin, Manage Dashboard (`Rename…`, `Move to Group`)                                                                                                                                                                                                        |

### Keyboard Shortcuts

- `⌘R`: Reload the current list.
- `⌘⇧R`: Refresh the selected enabled dashboard (or refresh the selected registry in **Browse Registries**).
- `⌘D`: Show or hide the live details pane (status, errors, version, group, last update time, and documentation).
- `⌘⇧K`: Add the selected enabled dashboard to Tinycast Quicklinks.
- `⌘⇧C`: Copy the selected dashboard's panel link, registry install link, or inbox webhook URL.
- `⌘.`: Pin or unpin the selected dashboard in Metrix.Bar's sidebar.
- `⌘E`: Rename the selected dashboard instance locally.
- `⌘⇧P`: Pause or resume delivery in **Search Inboxes**.

Common actions (`⌘K`) remain available even when the list is empty or Metrix.Bar is offline: **Refresh List**, **Open Metrix.Bar**, **Open Metrix.Bar Settings** (Agent, Registries, Account, General), and **Extension Preferences**. When enabled dashboards are loaded, **Refresh All Dashboards** (1 or more enabled) and **Add All to Tinycast Search** (2 or more enabled) are also available.

## Open Dashboards Directly from Tinycast Search

Add enabled dashboards to Tinycast's root search using built-in Quicklinks:

1. Enable Quicklinks once in Tinycast **Settings → Quicklinks → Enable quicklinks** (off by default).
2. In **Search Dashboards**, press `⌘⇧K` (**Add to Tinycast Search**) on an enabled dashboard, or open `⌘K` and choose **Add All to Tinycast Search** to import every enabled dashboard at once using its display name.
3. Confirm Tinycast's deeplink prompt and save. Saved Quicklinks open Metrix.Bar directly without querying the list first.

## Browse Registries & Inspect Plus Inboxes

- **Browse Registries**: Filter across Official, Awesome, and custom registries (`⌘P`), press `Return` to open Metrix.Bar's install confirmation sheet, open already-installed instances directly, copy install links (`⌘⇧C`), or refresh a registry catalog (`⌘⇧R`).
- **Search Inboxes**: Browse Plus Inboxes, press `Return` to inspect recent email and webhook messages with live preview and full-screen view, copy email addresses or webhook URLs (`⌘⇧C`), or pause and resume incoming deliveries (`⌘⇧P`).

## Troubleshooting

| Message                                                        | Common Cause                                                                            | What to Do                                                                                                        |
| :------------------------------------------------------------- | :-------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| **Could Not Connect to Metrix.Bar** / **Connection Timed Out** | Metrix.Bar is not running, Local API is turned off, or the local port changed.          | Launch Metrix.Bar, enable Local API in **Settings → Agent**, check **Local API URL**, and press `⌘R`.             |
| **Check Connection Preferences**                               | Local API URL or API Token format is invalid.                                           | Open **Settings → Extensions → Metrix.Bar** and paste the exact local HTTP URL and token shown in Agent settings. |
| **Authentication Failed**                                      | API Token does not match or was regenerated.                                            | Copy the current token from Metrix.Bar **Settings → Agent** and update **API Token** in preferences.              |
| **Metrix.Bar Plus Required**                                   | Action requires Plus (for example, Plus Inboxes or exceeding the Free dashboard limit). | Choose **Open Account Settings** to review or activate Metrix.Bar Plus.                                           |
| **Action Unavailable**                                         | Dashboard has no interactive panel, is disabled, or Standalone App mode is turned off.  | Enable the dashboard or its standalone app mode in Metrix.Bar dashboard settings.                                 |
| **No Dashboards Installed**                                    | No dashboards are installed yet.                                                        | Use **Browse Registries** or open Metrix.Bar to install a dashboard, then press `⌘R`.                             |

### Privacy & Network Access

Quicklinks, copied panel/install links, and error messages never expose your API token or inbox webhook secrets. **Copy Webhook URL** copies the inbox's full secret-bearing webhook URL as concealed clipboard text; treat copied webhook URLs as secrets and do not share them publicly. All dashboard, registry, and inbox requests stay on your Mac via Metrix.Bar's local API; dashboard icons are fetched from Iconify or the dashboard's icon URL when needed.

## License

[MIT License](https://github.com/agili-app/metrix-bar-tinycast/blob/main/LICENSE)

Copyright 2026 Agili
