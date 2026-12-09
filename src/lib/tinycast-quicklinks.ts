import { execFile } from "node:child_process";

import { countBy } from "es-toolkit";

import { dashboardDisplayName, dashboardPanelURL, dashboardURL, type NamedDashboard } from "./deeplinks";

const TINYCAST_CREATE_QUICKLINK_URL = "tinycast://command/create-quicklink";
// Matches Tinycast's DeepLinkInput.maximumParameterBytes.
const TINYCAST_MAX_CONTEXT_BYTES = 65_536;

export interface QuicklinkDashboard extends NamedDashboard {
  enabled: boolean;
}

export class QuicklinkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuicklinkError";
  }
}

function encodeQuicklinkContext(payload: unknown): string {
  const json = JSON.stringify(payload);
  if (new TextEncoder().encode(json).byteLength > TINYCAST_MAX_CONTEXT_BYTES) {
    throw new QuicklinkError("Too many dashboards to import at once. Add individual dashboards instead.");
  }
  return `${TINYCAST_CREATE_QUICKLINK_URL}?context=${encodeURIComponent(json)}`;
}

export function tinycastQuicklinkURL(dashboard: QuicklinkDashboard): string {
  if (!dashboard.enabled) {
    throw new QuicklinkError("Only enabled dashboards can be added as Quicklinks");
  }
  return encodeQuicklinkContext({
    name: dashboardDisplayName(dashboard),
    link: dashboardPanelURL(dashboard.id),
  });
}

export function tinycastBatchQuicklinksURL(dashboards: readonly QuicklinkDashboard[]): string | undefined {
  const enabled = dashboards.filter((dashboard) => dashboard.enabled);
  if (enabled.length === 0) return undefined;

  // Tinycast deduplicates batch imports by case-insensitive name, so disambiguate duplicate names with the ID.
  const counts = countBy(enabled, (dashboard) => dashboardDisplayName(dashboard).toLowerCase());

  return encodeQuicklinkContext(
    enabled.map((dashboard) => {
      const base = dashboardDisplayName(dashboard);
      const name = (counts[base.toLowerCase()] ?? 0) > 1 && base !== dashboard.id ? `${base} (${dashboard.id})` : base;
      return { name, link: dashboardURL(dashboard) };
    }),
  );
}

// Extension `open()` intercepts `tinycast://` URLs; launching via macOS `open` routes through Tinycast's deeplink consent flow.
export function openTinycastDeeplink(url: string): Promise<void> {
  if (!url.startsWith("tinycast://")) {
    return Promise.reject(new QuicklinkError("Invalid Tinycast deeplink"));
  }
  return new Promise((resolve, reject) => {
    execFile("/usr/bin/open", [url], {}, (error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}
