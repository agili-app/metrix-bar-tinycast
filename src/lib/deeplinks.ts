import { execFile } from "node:child_process";

export const APP_URL = "metrixbar://open";
export const AGENT_SETTINGS_URL = "metrixbar://settings/agent";

const TINYCAST_CREATE_QUICKLINK_URL = "tinycast://command/create-quicklink";
// Matches Tinycast's DeepLinkInput.maximumParameterBytes.
const TINYCAST_MAX_CONTEXT_BYTES = 65_536;

export interface QuicklinkDashboard {
  id: string;
  title?: string;
  enabled: boolean;
}

export function isDashboardID(id: string): boolean {
  return id.length > 0 && id !== "." && id !== ".." && !/[/\\\0\uD800-\uDFFF]/u.test(id);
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

function encodeQuicklinkContext(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (new TextEncoder().encode(json).byteLength > TINYCAST_MAX_CONTEXT_BYTES) {
    throw new Error("Too many dashboards to import at once. Add individual dashboards instead.");
  }
  return `${TINYCAST_CREATE_QUICKLINK_URL}?context=${encodeURIComponent(json)}`;
}

export function tinycastQuicklinkURL(dashboard: QuicklinkDashboard): string {
  if (!dashboard.enabled) {
    throw new Error("Only enabled dashboards can be added as Quicklinks");
  }
  return encodeQuicklinkContext({
    name: dashboard.title?.trim() || dashboard.id,
    link: dashboardURL(dashboard),
  });
}

export function tinycastBatchQuicklinksURL(dashboards: readonly QuicklinkDashboard[]): string | undefined {
  const enabled = dashboards.filter((dashboard) => dashboard.enabled);
  if (enabled.length === 0) return undefined;

  // Tinycast deduplicates batch imports by case-insensitive name, so disambiguate duplicate titles with the ID.
  const counts = new Map<string, number>();
  for (const dashboard of enabled) {
    const key = (dashboard.title?.trim() || dashboard.id).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return encodeQuicklinkContext(
    enabled.map((dashboard) => {
      const base = dashboard.title?.trim() || dashboard.id;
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
