import {
  Action,
  ActionPanel,
  Cache,
  getPreferenceValues,
  Icon,
  type Image,
  Keyboard,
  List,
  openExtensionPreferences,
  showToast,
  Toast,
} from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useEffect, useMemo, useRef, useState } from "react";

import { dashboardIconSource, fetchIconifySVGs, resolveIconifyName } from "./lib/dashboard-icons";
import { getEmptyView } from "./lib/dashboard-state";
import {
  AGENT_SETTINGS_URL,
  APP_URL,
  dashboardSettingsURL,
  dashboardURL,
  openTinycastDeeplink,
  tinycastBatchQuicklinksURL,
  tinycastQuicklinkURL,
} from "./lib/deeplinks";
import { type Dashboard, fetchDashboards } from "./lib/metrix";

async function openQuicklinkEditor(buildUrl: () => string | undefined): Promise<void> {
  try {
    const url = buildUrl();
    if (!url) return;
    await openTinycastDeeplink(url);
  } catch (error) {
    await showToast({
      style: Toast.Style.Failure,
      title: "Could Not Open Tinycast Quicklink",
      message: error instanceof Error ? error.message : "Make sure Quicklinks are enabled in Tinycast settings.",
    });
  }
}

function useInlineIcons(dashboards: readonly Dashboard[]): Record<string, string> {
  const cache = useMemo(() => new Cache({ namespace: "iconify-v1" }), []);
  const [fetched, setFetched] = useState<Record<string, string>>({});

  const iconifyNames = useMemo(() => {
    const unique = new Set<string>();
    for (const dashboard of dashboards) {
      const name = resolveIconifyName(dashboard.icon);
      if (name) unique.add(name);
    }
    return [...unique].sort();
  }, [dashboards]);

  const iconifyKey = iconifyNames.join(",");

  const inlineIcons = useMemo(() => {
    const resolved: Record<string, string> = {};
    for (const name of iconifyNames) {
      const svg = fetched[name] ?? cache.get(name);
      if (svg) resolved[name] = svg;
    }
    return resolved;
  }, [cache, fetched, iconifyNames]);

  useEffect(() => {
    const names = iconifyKey ? iconifyKey.split(",") : [];
    const missing = names.filter((name) => !cache.has(name));
    if (missing.length === 0) return;

    const controller = new AbortController();
    void fetchIconifySVGs(missing, controller.signal).then((loaded) => {
      if (controller.signal.aborted) return;
      const entries = Object.entries(loaded);
      if (entries.length === 0) return;
      for (const [name, svg] of entries) {
        cache.set(name, svg);
      }
      setFetched((previous) => ({ ...previous, ...loaded }));
    });

    return () => controller.abort();
  }, [cache, iconifyKey]);

  return inlineIcons;
}

function CommonActions({ dashboards, refresh }: { dashboards: readonly Dashboard[]; refresh: () => void }) {
  const enabledCount = dashboards.filter((dashboard) => dashboard.enabled).length;
  return (
    <ActionPanel.Section>
      {enabledCount > 1 && (
        <Action
          title="Add All to Tinycast Search"
          icon={Icon.PlusSquare}
          onAction={() => openQuicklinkEditor(() => tinycastBatchQuicklinksURL(dashboards))}
        />
      )}
      <Action
        title="Refresh Dashboards"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={refresh}
      />
      <Action.Open title="Open Metrix.Bar" icon="icon.png" target={APP_URL} />
      <Action.Open title="Open Agent Settings" icon={Icon.Gear} target={AGENT_SETTINGS_URL} />
      <Action title="Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
    </ActionPanel.Section>
  );
}

function DashboardActions({
  dashboard,
  dashboards,
  icon,
  refresh,
}: {
  dashboard: Dashboard;
  dashboards: readonly Dashboard[];
  icon: Image.ImageLike;
  refresh: () => void;
}) {
  const url = dashboardURL(dashboard);
  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.Open
          title={dashboard.enabled ? "Open Panel" : "Open Dashboard Settings"}
          icon={dashboard.enabled ? icon : Icon.Gear}
          target={url}
        />
        {dashboard.enabled && (
          <>
            <Action.Open title="Open Dashboard Settings" icon={Icon.Gear} target={dashboardSettingsURL(dashboard.id)} />
            <Action
              title="Add to Tinycast Search"
              icon={Icon.PlusCircle}
              shortcut={{ modifiers: ["cmd", "shift"], key: "k" }}
              onAction={() => openQuicklinkEditor(() => tinycastQuicklinkURL(dashboard))}
            />
            <Action.CopyToClipboard
              title="Copy Panel Link"
              icon={Icon.CopyClipboard}
              shortcut={Keyboard.Shortcut.Common.Copy}
              content={url}
            />
          </>
        )}
      </ActionPanel.Section>
      <CommonActions dashboards={dashboards} refresh={refresh} />
    </ActionPanel>
  );
}

export default function SearchDashboards() {
  const { apiUrl, apiToken } = getPreferenceValues<Preferences>();
  const abortable = useRef<AbortController | null>(null);
  const state = usePromise(
    (url: string, token: string) => fetchDashboards({ apiUrl: url, apiToken: token }, abortable.current?.signal),
    [apiUrl, apiToken],
    { abortable, onError: () => undefined },
  );
  const { data: dashboards = [], error, isLoading, revalidate } = state;
  const inlineIcons = useInlineIcons(dashboards);

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search dashboards by title or ID…">
      <List.EmptyView
        icon={!isLoading && error ? Icon.ExclamationMark : Icon.AppWindowGrid3x3}
        {...getEmptyView(state)}
        actions={
          <ActionPanel>
            <CommonActions dashboards={dashboards} refresh={revalidate} />
          </ActionPanel>
        }
      />
      {dashboards.map((dashboard) => {
        const source = dashboardIconSource(dashboard.icon, inlineIcons);
        const icon: Image.ImageLike = source ? { source, fallback: Icon.AppWindow } : Icon.AppWindow;
        return (
          <List.Item
            key={dashboard.id}
            id={dashboard.id}
            title={dashboard.title || dashboard.id}
            subtitle={dashboard.title ? dashboard.id : undefined}
            icon={icon}
            keywords={[dashboard.id]}
            accessories={dashboard.enabled ? [] : [{ tag: "Disabled", tooltip: dashboard.disabled_reason }]}
            actions={
              <DashboardActions dashboard={dashboard} dashboards={dashboards} icon={icon} refresh={revalidate} />
            }
          />
        );
      })}
    </List>
  );
}
