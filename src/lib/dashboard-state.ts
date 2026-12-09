import type { List } from "@raycast/api";
import type { AsyncState } from "@raycast/utils";

import { dashboardDisplayName } from "./deeplinks";
import {
  type ConnectionErrorKind,
  type Dashboard,
  type DashboardDetail,
  type InboxAddress,
  type InboxParsedMessage,
  MetrixError,
} from "./metrix";

export interface EmptyViewCopy {
  loadingTitle: string;
  emptyTitle: string;
  emptyDescription: string;
  noMatchTitle: string;
  noMatchDescription: string;
  fallbackErrorTitle: string;
  fallbackErrorDescription: string;
}

const DEFAULT_DASHBOARD_COPY: EmptyViewCopy = {
  loadingTitle: "Loading Dashboards…",
  emptyTitle: "No Dashboards Installed",
  emptyDescription: "Open Metrix.Bar to install a dashboard, then refresh this list.",
  noMatchTitle: "No Matching Dashboards",
  noMatchDescription: "Try another name, title, group, or dashboard ID.",
  fallbackErrorTitle: "Could Not Load Dashboards",
  fallbackErrorDescription: "Refresh dashboards and try again.",
};

const errorTitles: Record<ConnectionErrorKind, string> = {
  configuration: "Check Connection Preferences",
  authentication: "Authentication Failed",
  subscription: "Metrix.Bar Plus Required",
  account: "Check Metrix.Bar Account",
  conflict: "Action Unavailable",
  not_found: "Item Not Found",
  rate_limit: "Rate Limit Exceeded",
  unavailable: "Could Not Connect to Metrix.Bar",
  timeout: "Connection Timed Out",
  response: "Could Not Load Data",
};

export function getEmptyView<T>(
  state: AsyncState<T[]>,
  copy: Partial<EmptyViewCopy> = {},
): Pick<List.EmptyView.Props, "title" | "description"> {
  const text: EmptyViewCopy = { ...DEFAULT_DASHBOARD_COPY, ...copy };
  if (state.isLoading) return { title: text.loadingTitle };
  if (state.error) {
    if (state.error instanceof MetrixError) {
      const title = state.error.kind === "response" ? text.fallbackErrorTitle : errorTitles[state.error.kind];
      return { title, description: state.error.message };
    }
    return { title: text.fallbackErrorTitle, description: text.fallbackErrorDescription };
  }
  return state.data?.length
    ? { title: text.noMatchTitle, description: text.noMatchDescription }
    : { title: text.emptyTitle, description: text.emptyDescription };
}

export function dashboardSubtitle(
  dashboard: Pick<Dashboard, "id" | "name" | "title" | "dashboard_id">,
): string | undefined {
  const primary = dashboardDisplayName(dashboard);
  const title = dashboard.title?.trim();
  if (title && title !== primary) return title;
  if (dashboard.dashboard_id && dashboard.dashboard_id !== primary) return dashboard.dashboard_id;
  if (dashboard.id !== primary && !dashboard.id.startsWith("instance-")) return dashboard.id;
  return undefined;
}

export function dashboardKeywords(dashboard: Dashboard): string[] {
  const values = [dashboard.id, dashboard.dashboard_id, dashboard.title, dashboard.group, dashboard.category];
  const unique = new Set<string>();
  for (const value of values) {
    const trimmed = value?.trim();
    if (trimmed) unique.add(trimmed);
  }
  return [...unique];
}

export type DashboardFilter = "all" | "enabled" | "disabled" | "updates" | `group:${string}`;

export interface DashboardSection {
  id: string;
  title?: string;
  isPinnedSection: boolean;
  items: Dashboard[];
}

export function filterAndGroupDashboards(
  dashboards: readonly Dashboard[],
  filter: DashboardFilter,
): DashboardSection[] {
  const filtered = dashboards.filter((dashboard) => {
    if (filter === "enabled") return dashboard.enabled;
    if (filter === "disabled") return !dashboard.enabled;
    if (filter === "updates") return Boolean(dashboard.update_available);
    if (filter.startsWith("group:")) return dashboard.group === filter.slice("group:".length);
    return true;
  });
  if (filtered.length === 0) return [];

  if (filter.startsWith("group:")) {
    return [{ id: filter, title: filter.slice("group:".length), isPinnedSection: false, items: filtered }];
  }

  const pinned = filtered.filter((dashboard) => dashboard.pinned);
  const rest = filtered.filter((dashboard) => !dashboard.pinned);

  const hasGroups = rest.some((dashboard) => Boolean(dashboard.group?.trim()));
  if (pinned.length === 0 && !hasGroups) {
    return [{ id: "all", isPinnedSection: false, items: filtered }];
  }

  const sections: DashboardSection[] = [];
  if (pinned.length > 0) {
    sections.push({ id: "pinned", title: "Pinned", isPinnedSection: true, items: pinned });
  }

  if (!hasGroups) {
    if (rest.length > 0) {
      sections.push({ id: "dashboards", title: "Dashboards", isPinnedSection: false, items: rest });
    }
    return sections;
  }

  const byGroup = new Map<string, Dashboard[]>();
  const ungrouped: Dashboard[] = [];
  for (const dashboard of rest) {
    const groupName = dashboard.group?.trim();
    if (groupName) {
      let bucket = byGroup.get(groupName);
      if (!bucket) {
        bucket = [];
        byGroup.set(groupName, bucket);
      }
      bucket.push(dashboard);
    } else {
      ungrouped.push(dashboard);
    }
  }

  for (const [groupName, items] of byGroup) {
    sections.push({ id: `group:${groupName}`, title: groupName, isPinnedSection: false, items });
  }
  if (ungrouped.length > 0) {
    sections.push({ id: "other", title: "Other Dashboards", isPinnedSection: false, items: ungrouped });
  }
  return sections;
}

export function formatDashboardDetailMarkdown(
  dashboard: Dashboard,
  detail?: DashboardDetail,
  detailError?: Error,
): string {
  const parts: string[] = [`# ${dashboardDisplayName(dashboard)}`];
  if (dashboard.description?.trim()) {
    parts.push(dashboard.description.trim());
  }
  if (detail?.error?.trim()) {
    parts.push(`## Error\n\n\`\`\`\n${detail.error.trim()}\n\`\`\``);
  }
  if (detail?.widget_error?.trim()) {
    parts.push(`## Widget Error\n\n\`\`\`\n${detail.widget_error.trim()}\n\`\`\``);
  }
  if (detailError) {
    parts.push(`> Could not load live snapshot: ${detailError.message}`);
  }
  const docs = detail?.docs?.trim() || dashboard.docs?.trim();
  if (docs) {
    parts.push(`## Documentation\n\n${docs}`);
  }
  return parts.join("\n\n");
}

export function formatAddresses(addresses: readonly InboxAddress[]): string {
  return addresses
    .map((entry) => (entry.name?.trim() ? `${entry.name.trim()} <${entry.address}>` : entry.address))
    .join(", ");
}

export function formatTimestamp(value: string | number | null | undefined): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;
  const date = typeof value === "number" ? new Date(value) : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toLocaleString();
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatInboxMessageMarkdown(message: InboxParsedMessage): string {
  const subject = message.parsed.subject.trim() || message.subject.trim() || "(No Subject)";
  const body = message.parsed.text.trim() || "_Empty message body._";
  const parts = [`# ${subject}`, body];
  if (message.parsed.truncated) {
    parts.push("> Message body was truncated by Metrix.Bar.");
  }
  if (message.parsed.attachments.length > 0) {
    const lines = message.parsed.attachments.map(
      (attachment) => `- ${attachment.name || "Attachment"} (${attachment.type}, ${formatBytes(attachment.size)})`,
    );
    parts.push(`## Attachments\n\n${lines.join("\n")}`);
  }
  return parts.join("\n\n");
}
