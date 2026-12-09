import { execFile } from "node:child_process";

export const APP_URL = "metrixbar://open";
export const REFRESH_ALL_URL = "metrixbar://refresh";
export const SETTINGS_GENERAL_URL = "metrixbar://settings/general";
export const AGENT_SETTINGS_URL = "metrixbar://settings/agent";
export const REGISTRIES_SETTINGS_URL = "metrixbar://settings/registries";
export const ACCOUNT_SETTINGS_URL = "metrixbar://settings/account";

const TINYCAST_CREATE_QUICKLINK_URL = "tinycast://command/create-quicklink";
// Matches Tinycast's DeepLinkInput.maximumParameterBytes.
const TINYCAST_MAX_CONTEXT_BYTES = 65_536;

export type PanelURLMode = "open" | "toggle" | "window" | "app";

export interface NamedDashboard {
  id: string;
  name?: string;
  title?: string;
}

export interface QuicklinkDashboard extends NamedDashboard {
  enabled: boolean;
}

export function isDashboardID(id: string): boolean {
  return id.length > 0 && id !== "." && id !== ".." && !/[/\\\0\uD800-\uDFFF]/u.test(id);
}

export function isRegistrySlug(slug: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug);
}

export function isRegistryDashboardID(id: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(id);
}

export function isSafeExternalURL(value?: string): value is string {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function dashboardDisplayName(dashboard: NamedDashboard): string {
  return dashboard.name?.trim() || dashboard.title?.trim() || dashboard.id;
}

export function dashboardURL(dashboard: { id: string; enabled: boolean }): string {
  if (!isDashboardID(dashboard.id)) {
    throw new Error("Invalid dashboard ID");
  }
  const route = dashboard.enabled ? "panel" : "open";
  return `metrixbar://${route}/${encodeURIComponent(dashboard.id)}`;
}

export function dashboardSettingsURL(id: string): string {
  return dashboardURL({ id, enabled: false });
}

export function dashboardPanelModeURL(id: string, mode: PanelURLMode): string {
  if (!isDashboardID(id)) {
    throw new Error("Invalid dashboard ID");
  }
  const encoded = encodeURIComponent(id);
  return mode === "open" ? `metrixbar://panel/${encoded}` : `metrixbar://panel/${encoded}/${mode}`;
}

export function dashboardRefreshURL(id: string): string {
  if (!isDashboardID(id)) {
    throw new Error("Invalid dashboard ID");
  }
  return `metrixbar://refresh/${encodeURIComponent(id)}`;
}

export function registryInstallURL(entryId: string, registryId?: string): string {
  if (!isRegistryDashboardID(entryId)) {
    throw new Error("Invalid registry dashboard ID");
  }
  if (!registryId || registryId === "official") {
    return `metrixbar://install/${entryId}`;
  }
  if (!isRegistrySlug(registryId)) {
    throw new Error("Invalid registry ID");
  }
  return `metrixbar://install/${entryId}?registry=${registryId}`;
}

function encodeQuicklinkContext(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (new TextEncoder().encode(json).byteLength > TINYCAST_MAX_CONTEXT_BYTES) {
    throw new Error("Too many dashboards to import at once. Add individual dashboards instead.");
  }
  return `${TINYCAST_CREATE_QUICKLINK_URL}?context=${encodeURIComponent(json)}`;
}

export function tinycastQuicklinkURL(dashboard: QuicklinkDashboard, mode: PanelURLMode = "open"): string {
  if (!dashboard.enabled) {
    throw new Error("Only enabled dashboards can be added as Quicklinks");
  }
  return encodeQuicklinkContext({
    name: dashboardDisplayName(dashboard),
    link: dashboardPanelModeURL(dashboard.id, mode),
  });
}

export function tinycastBatchQuicklinksURL(dashboards: readonly QuicklinkDashboard[]): string | undefined {
  const enabled = dashboards.filter((dashboard) => dashboard.enabled);
  if (enabled.length === 0) return undefined;

  // Tinycast deduplicates batch imports by case-insensitive name, so disambiguate duplicate names with the ID.
  const counts = new Map<string, number>();
  for (const dashboard of enabled) {
    const key = dashboardDisplayName(dashboard).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return encodeQuicklinkContext(
    enabled.map((dashboard) => {
      const base = dashboardDisplayName(dashboard);
      const name =
        (counts.get(base.toLowerCase()) ?? 0) > 1 && base !== dashboard.id ? `${base} (${dashboard.id})` : base;
      return { name, link: dashboardURL(dashboard) };
    }),
  );
}

// Extension `open()` intercepts `tinycast://` URLs; launching via macOS `open` routes through Tinycast's deeplink consent flow.
export function openTinycastDeeplink(url: string): Promise<void> {
  if (!url.startsWith("tinycast://")) {
    return Promise.reject(new Error("Invalid Tinycast deeplink"));
  }
  return new Promise((resolve, reject) => {
    execFile("/usr/bin/open", [url], {}, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}
