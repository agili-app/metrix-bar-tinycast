import type { AsyncState } from "@raycast/utils";
import { describe, expect, it } from "vite-plus/test";

import {
  dashboardKeywords,
  dashboardSubtitle,
  filterAndGroupDashboards,
  formatDashboardDetailMarkdown,
  formatInboxMessageMarkdown,
  getEmptyView,
} from "../src/lib/dashboard-state";
import { type Dashboard, MetrixError } from "../src/lib/metrix";

function makeDashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    id: "instance-1234567890abcdef",
    dashboard_id: "github-repo",
    name: "GitHub Repository",
    title: "GitHub Repository",
    enabled: true,
    pinned: false,
    status: "ok",
    protocol_version: "0",
    ...overrides,
  };
}

const dashboards: Dashboard[] = [makeDashboard({ id: "a", dashboard_id: "a", name: "A" })];

describe("dashboard list feedback and grouping", () => {
  it.each<AsyncState<Dashboard[]>>([
    { isLoading: true },
    { isLoading: true, data: dashboards },
    { isLoading: true, error: new MetrixError("unavailable", "Old error") },
  ])("prioritizes loading feedback while entering or retrying", (state) => {
    expect(getEmptyView(state)).toEqual({ title: "Loading Dashboards…" });
  });

  it.each([
    ["configuration", "Check Connection Preferences"],
    ["authentication", "Authentication Failed"],
    ["subscription", "Metrix.Bar Plus Required"],
    ["account", "Check Metrix.Bar Account"],
    ["conflict", "Action Unavailable"],
    ["not_found", "Item Not Found"],
    ["rate_limit", "Rate Limit Exceeded"],
    ["unavailable", "Could Not Connect to Metrix.Bar"],
    ["timeout", "Connection Timed Out"],
    ["response", "Could Not Load Dashboards"],
  ] as const)("explains %s errors", (kind, title) => {
    expect(getEmptyView({ isLoading: false, error: new MetrixError(kind, "Recovery instructions") })).toEqual({
      title,
      description: "Recovery instructions",
    });
  });

  it("distinguishes an empty installation from a search with no matches", () => {
    expect(getEmptyView({ isLoading: false, data: [] }).title).toBe("No Dashboards Installed");
    expect(getEmptyView({ isLoading: false, data: dashboards }).title).toBe("No Matching Dashboards");
  });

  it("keeps unexpected internal errors out of user-facing feedback", () => {
    expect(getEmptyView({ isLoading: false, error: new Error("private response") })).toEqual({
      title: "Could Not Load Dashboards",
      description: "Refresh dashboards and try again.",
    });
  });

  it("computes clean subtitles and deduplicated search keywords", () => {
    const renamed = makeDashboard({
      id: "instance-abcdef123456",
      dashboard_id: "github-repo",
      name: "Work GitHub",
      title: "GitHub Repository",
      group: "Work",
      category: "development",
    });
    expect(dashboardSubtitle(renamed)).toBe("GitHub Repository");
    expect(dashboardKeywords(renamed)).toEqual([
      "instance-abcdef123456",
      "github-repo",
      "GitHub Repository",
      "Work",
      "development",
    ]);

    const randomInstance = makeDashboard({
      id: "instance-abcdef123456",
      dashboard_id: "github-repo",
      name: "GitHub Repository",
      title: "GitHub Repository",
    });
    expect(dashboardSubtitle(randomInstance)).toBe("github-repo");
  });

  it("partitions dashboards by pinned state and custom groups", () => {
    const items = [
      makeDashboard({ id: "p1", name: "Pinned One", pinned: true, group: "Work" }),
      makeDashboard({ id: "w1", name: "Work Item", group: "Work", update_available: true }),
      makeDashboard({ id: "o1", name: "Ungrouped", enabled: false }),
    ];

    const allSections = filterAndGroupDashboards(items, "all");
    expect(allSections.map((section) => [section.title, section.items.map((item) => item.id)])).toEqual([
      ["Pinned", ["p1"]],
      ["Work", ["w1"]],
      ["Other Dashboards", ["o1"]],
    ]);

    expect(filterAndGroupDashboards(items, "updates").flatMap((s) => s.items.map((i) => i.id))).toEqual(["w1"]);
    expect(filterAndGroupDashboards(items, "disabled").flatMap((s) => s.items.map((i) => i.id))).toEqual(["o1"]);
    expect(filterAndGroupDashboards(items, "group:Work").flatMap((s) => s.items.map((i) => i.id))).toEqual([
      "p1",
      "w1",
    ]);
  });

  it("formats dashboard detail diagnostics and parsed inbox messages", () => {
    const detailMd = formatDashboardDetailMarkdown(
      makeDashboard({ name: "Work GitHub", description: "Repo metrics" }),
      {
        id: "instance-1",
        status: "error",
        updated_at: "2026-12-09T10:00:00Z",
        revision: 4,
        error: "HTTP 403",
        widget_error: "Widget timeout",
        docs: "Configure token in settings.",
      },
    );
    expect(detailMd).toContain("# Work GitHub");
    expect(detailMd).toContain("HTTP 403");
    expect(detailMd).toContain("Widget timeout");
    expect(detailMd).toContain("Configure token in settings.");

    const msgMd = formatInboxMessageMarkdown({
      seq: 1,
      inbox_id: "alerts",
      source: "email",
      received_at: 1796800000000,
      size: 2048,
      subject: "Alert",
      sender: "ops@example.com",
      parsed: {
        subject: "Alert",
        from: [{ address: "ops@example.com" }],
        to: [{ address: "alerts@agili-inbox.com" }],
        cc: [],
        text: "All systems recovered.",
        attachments: [{ name: "report.txt", size: 512, type: "text/plain" }],
        truncated: true,
      },
    });
    expect(msgMd).toContain("# Alert");
    expect(msgMd).toContain("All systems recovered.");
    expect(msgMd).toContain("report.txt (text/plain, 512 B)");
    expect(msgMd).toContain("truncated");
  });
});
