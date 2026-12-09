import { describe, expect, it } from "vite-plus/test";

import {
  dashboardDisplayName,
  dashboardPanelModeURL,
  dashboardRefreshURL,
  dashboardSettingsURL,
  dashboardURL,
  isSafeExternalURL,
  openTinycastDeeplink,
  registryInstallURL,
  tinycastBatchQuicklinksURL,
  tinycastQuicklinkURL,
} from "../src/lib/deeplinks";

describe("dashboard navigation", () => {
  it("opens an enabled dashboard panel even when its worker reports an error", () => {
    const dashboard = { id: "official--github-repo", enabled: true, status: "error" };
    expect(dashboardURL(dashboard)).toBe("metrixbar://panel/official--github-repo");
  });

  it("opens settings for disabled dashboards without enabling them", () => {
    expect(dashboardURL({ id: "official--github-repo", enabled: false })).toBe(
      "metrixbar://open/official--github-repo",
    );
    expect(dashboardSettingsURL("official--github-repo")).toBe("metrixbar://open/official--github-repo");
  });

  it("builds panel mode and refresh URLs without appending /open", () => {
    expect(dashboardPanelModeURL("github-repo", "open")).toBe("metrixbar://panel/github-repo");
    expect(dashboardPanelModeURL("github-repo", "toggle")).toBe("metrixbar://panel/github-repo/toggle");
    expect(dashboardPanelModeURL("github-repo", "window")).toBe("metrixbar://panel/github-repo/window");
    expect(dashboardPanelModeURL("github-repo", "app")).toBe("metrixbar://panel/github-repo/app");
    expect(dashboardRefreshURL("github-repo")).toBe("metrixbar://refresh/github-repo");
  });

  it("preserves opaque instance IDs as one encoded path segment", () => {
    const id = "Mixed.ID 看板📊?#%";
    const url = dashboardURL({ id, enabled: true });
    expect(url).toBe("metrixbar://panel/Mixed.ID%20%E7%9C%8B%E6%9D%BF%F0%9F%93%8A%3F%23%25");
    expect(decodeURIComponent(new URL(url).pathname.slice(1))).toBe(id);
  });

  it.each(["", ".", "..", "a/b", "a\\b", "a\0b", "a\ud800", "\udc00b"])("rejects ambiguous ID %j", (id) => {
    expect(() => dashboardURL({ id, enabled: true })).toThrow("Invalid dashboard ID");
    expect(() => dashboardSettingsURL(id)).toThrow("Invalid dashboard ID");
    expect(() => dashboardPanelModeURL(id, "window")).toThrow("Invalid dashboard ID");
    expect(() => dashboardRefreshURL(id)).toThrow("Invalid dashboard ID");
  });

  it("prefers local display name over author title and instance ID", () => {
    expect(dashboardDisplayName({ id: "instance-1", name: "Work GitHub", title: "GitHub Repository" })).toBe(
      "Work GitHub",
    );
    expect(dashboardDisplayName({ id: "instance-1", name: "  ", title: "GitHub Repository" })).toBe(
      "GitHub Repository",
    );
    expect(dashboardDisplayName({ id: "instance-1", name: "" })).toBe("instance-1");
  });

  it("builds validated registry install links and checks external URLs", () => {
    expect(registryInstallURL("github-repo")).toBe("metrixbar://install/github-repo");
    expect(registryInstallURL("github-repo", "official")).toBe("metrixbar://install/github-repo");
    expect(registryInstallURL("my_dash", "awesome")).toBe("metrixbar://install/my_dash?registry=awesome");
    expect(() => registryInstallURL("bad.id")).toThrow("Invalid registry dashboard ID");
    expect(() => registryInstallURL("github-repo", "Bad_Slug")).toThrow("Invalid registry ID");

    expect(isSafeExternalURL("https://metrix.bar/")).toBe(true);
    expect(isSafeExternalURL("javascript:alert(1)")).toBe(false);
    expect(isSafeExternalURL("file:///etc/passwd")).toBe(false);
  });
});

describe("Tinycast Quicklink deeplinks", () => {
  it("builds a prefilled create-quicklink URL using the local instance name", () => {
    const url = new URL(
      tinycastQuicklinkURL({ id: "instance-1", name: "Work GitHub", title: "GitHub Activity", enabled: true }),
    );
    expect(`${url.protocol}//${url.host}${url.pathname}`).toBe("tinycast://command/create-quicklink");
    expect(JSON.parse(url.searchParams.get("context") ?? "")).toEqual({
      name: "Work GitHub",
      link: "metrixbar://panel/instance-1",
    });
  });

  it("falls back to the instance ID when name and title are absent or blank", () => {
    const untitled = new URL(tinycastQuicklinkURL({ id: "system-monitor", name: "  ", title: "   ", enabled: true }));
    expect(JSON.parse(untitled.searchParams.get("context") ?? "")).toEqual({
      name: "system-monitor",
      link: "metrixbar://panel/system-monitor",
    });
  });

  it("rejects disabled dashboards when creating a Quicklink", () => {
    expect(() => tinycastQuicklinkURL({ id: "off", name: "Disabled", enabled: false })).toThrow(
      "Only enabled dashboards can be added as Quicklinks",
    );
  });

  it("builds a batch Quicklink import URL using local names and disambiguating duplicates", () => {
    const raw = tinycastBatchQuicklinksURL([
      { id: "gh-work", name: "GitHub", title: "GitHub Repo", enabled: true },
      { id: "gh-personal", name: "github", title: "GitHub Repo", enabled: true },
      { id: "paused", name: "Paused", enabled: false },
      { id: "solo", enabled: true },
    ]);
    expect(raw).toBeDefined();
    const url = new URL(raw!);
    expect(`${url.protocol}//${url.host}${url.pathname}`).toBe("tinycast://command/create-quicklink");
    expect(JSON.parse(url.searchParams.get("context") ?? "")).toEqual([
      { name: "GitHub (gh-work)", link: "metrixbar://panel/gh-work" },
      { name: "github (gh-personal)", link: "metrixbar://panel/gh-personal" },
      { name: "solo", link: "metrixbar://panel/solo" },
    ]);
  });

  it("returns undefined when no dashboards are enabled", () => {
    expect(tinycastBatchQuicklinksURL([])).toBeUndefined();
    expect(tinycastBatchQuicklinksURL([{ id: "off", enabled: false }])).toBeUndefined();
  });

  it("rejects batch imports that exceed Tinycast's 64 KiB context limit", () => {
    const huge = Array.from({ length: 1_200 }, (_, index) => ({
      id: `dashboard-instance-${index}`,
      name: `Dashboard Instance Number ${index}`,
      enabled: true,
    }));
    expect(() => tinycastBatchQuicklinksURL(huge)).toThrow("Too many dashboards to import at once");
  });

  it("refuses to launch non-Tinycast URLs via openTinycastDeeplink", async () => {
    await expect(openTinycastDeeplink("https://example.com")).rejects.toThrow("Invalid Tinycast deeplink");
  });
});
