import type { AsyncState } from "@raycast/utils";
import { describe, expect, it } from "vite-plus/test";

import { type Dashboard, type DashboardDetail, MetrixError } from "../src/lib/metrix";
import {
  dashboardKeywords,
  dashboardSubtitle,
  filterAndGroupDashboards,
  formatBytes,
  formatDashboardDetailMarkdown,
  formatInboxMessageDetailMarkdown,
  formatInboxMessageMarkdown,
} from "../src/lib/presenters";
import { getEmptyView, resolveDetailState, resolveListStatus } from "../src/lib/view-state";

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
    expect(getEmptyView(resolveListStatus(state, state.data?.length ?? 0))).toEqual({ title: "Loading Dashboards…" });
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
    const status = resolveListStatus({ isLoading: false, error: new MetrixError(kind, "Recovery instructions") }, 0);
    expect(getEmptyView(status)).toEqual({
      title,
      description: "Recovery instructions",
    });
  });

  it("distinguishes an empty installation from a search with no matches", () => {
    expect(getEmptyView(resolveListStatus({ isLoading: false, data: [] }, 0)).title).toBe("No Dashboards Installed");
    expect(getEmptyView(resolveListStatus({ isLoading: false, data: dashboards }, dashboards.length)).title).toBe(
      "No Matching Dashboards",
    );
  });

  it("keeps unexpected internal errors out of user-facing feedback", () => {
    const status = resolveListStatus({ isLoading: false, error: new Error("private response") }, 0);
    expect(getEmptyView(status)).toEqual({
      title: "Could Not Load Dashboards",
      description: "Refresh dashboards and try again.",
    });
  });

  it("prevents stale cross-item detail data from leaking during selection switches", () => {
    const previousDetail: DashboardDetail = {
      id: "dash-a",
      status: "ok",
      updated_at: "2026-12-09T10:00:00Z",
      revision: 1,
    };

    expect(
      resolveDetailState(
        { isLoading: true, data: previousDetail },
        { active: true, matches: (detail) => detail.id === "dash-b" },
      ),
    ).toEqual({ status: "loading" });

    expect(
      resolveDetailState(
        { isLoading: true, data: previousDetail },
        { active: true, matches: (detail) => detail.id === "dash-a" },
      ),
    ).toEqual({ status: "loading", data: previousDetail });

    expect(
      resolveDetailState(
        { isLoading: false, data: previousDetail },
        { active: false, matches: (detail) => detail.id === "dash-a" },
      ),
    ).toEqual({ status: "idle" });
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

  it("partitions dashboards by pinned state and custom groups (including trimmed names)", () => {
    const items = [
      makeDashboard({ id: "p1", name: "Pinned One", pinned: true, group: " Work " }),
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

  it("formats dashboard detail diagnostics and masks unexpected errors", () => {
    const detailMd = formatDashboardDetailMarkdown(
      makeDashboard({ name: "Work GitHub", description: "Repo metrics" }),
      {
        status: "ready",
        data: {
          id: "instance-1",
          status: "error",
          updated_at: "2026-12-09T10:00:00Z",
          revision: 4,
          error: "HTTP 403",
          widget_error: "Widget timeout",
          docs: "Configure token in settings.",
        },
      },
    );
    expect(detailMd).toContain("# Work GitHub");
    expect(detailMd).toContain("HTTP 403");
    expect(detailMd).toContain("Widget timeout");
    expect(detailMd).toContain("Configure token in settings.");

    const maskedMd = formatDashboardDetailMarkdown(makeDashboard({ name: "Work GitHub" }), {
      status: "error",
      error: new Error("secret internal stack"),
    });
    expect(maskedMd).toContain("Refresh and try again.");
    expect(maskedMd).not.toContain("secret internal stack");
  });

  it("formats parsed inbox messages, byte sizes, and safe detail fallbacks", () => {
    const baseMessage = {
      seq: 1,
      inbox_id: "alerts",
      source: "email",
      received_at: 1796800000000,
      size: 2048,
      subject: "Alert",
      sender: "ops@example.com",
    };

    const msgMd = formatInboxMessageMarkdown({
      ...baseMessage,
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

    const errorMd = formatInboxMessageDetailMarkdown(
      baseMessage,
      { status: "error", error: new Error("private token leak") },
      { includeHeaderOnError: true },
    );
    expect(errorMd).toContain("# Alert");
    expect(errorMd).toContain("Refresh and try again.");
    expect(errorMd).not.toContain("private token leak");

    expect(formatBytes(-5)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
  });

  it("escapes untrusted Markdown and HTML in inbox previews to block remote tracking images", () => {
    const md = formatInboxMessageMarkdown({
      seq: 2,
      inbox_id: "alerts",
      source: "email",
      received_at: 1796800000000,
      size: 128,
      subject: "Hi\n![](https://tracker.example/sub.png)",
      sender: "evil@example.com",
      parsed: {
        subject: "Hi\n![](https://tracker.example/sub.png)",
        from: [{ address: "evil@example.com" }],
        to: [],
        cc: [],
        text: 'Body ![](https://tracker.example/p.png) and <img src="https://tracker.example/h.png">',
        attachments: [{ name: "![x](https://tracker.example/a.png)", size: 64, type: "text/plain" }],
      },
    });
    expect(md).not.toMatch(/(?<!\\)!\[/u);
    expect(md).not.toMatch(/(?<!\\)<img\b/iu);
    expect(md).toContain("\\!\\[\\](https://tracker.example/p.png)");
    expect(md).toContain("\\<img ");
  });
});
