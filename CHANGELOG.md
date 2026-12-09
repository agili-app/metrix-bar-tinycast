# Metrix.Bar for Tinycast Changelog

## [0.2.0]

- Display local renamed dashboard instance names (`name`), cleaner subtitles, and search across instance IDs, root dashboard IDs, titles, groups, and categories.
- Organize **Search Dashboards** into Pinned and custom sidebar group sections with filter dropdowns (`All`, `Enabled`, `Disabled`, `Updates Available`, and groups), error/update indicators, and a toggleable live details pane (`⌘D`) showing snapshot errors, metadata, and documentation.
- Add in-place dashboard controls: **Panel Actions** (`Open in Window`, `Toggle Panel`, `Close Panel`, `Open in Full Screen`, and Plus `Launch Standalone App`), single-dashboard refresh (`⌘⇧R`), enable/disable toggle, sidebar pin/unpin (`⌘.`), local rename (`⌘E`), and custom group assignment.
- Add the **Refresh All Dashboards** no-view command to refresh every enabled dashboard in the background with HUD feedback.
- Add the **Browse Registries** command to search Official, Awesome, and custom Metrix.Bar registries, inspect install/update status, refresh catalogs, and trigger confirmed installations.
- Add the **Search Inboxes** command for Metrix.Bar Plus users to copy email addresses or full webhook URLs, pause/resume deliveries, and read recent parsed messages.
- Parse RFC 9457 local API error codes to surface clear guidance for Plus limits, account status, and panel availability without exposing response bodies.

## [0.1.0]

- Search installed Metrix.Bar dashboards by title or instance ID natively in Tinycast.
- Open enabled dashboard panels or configure disabled dashboards.
- Add single (`⌘⇧K`) or all enabled dashboards to Tinycast root search via Quicklinks, or copy panel links (`⌘⇧C`).
- Display dashboard icons scaled to match Tinycast's native list rows via cached inline Iconify SVGs, with disabled states and manual refresh (`⌘R`).
- Connect through Metrix.Bar's local API using Tinycast-compatible `fetch`, with guidance for connection errors, authentication failures, and empty lists.
- Support installing directly via Tinycast **Install from GitHub** or **Add from folder**.
- Release under the [MIT License](https://github.com/agili-app/metrix-bar-tinycast/blob/main/LICENSE).
