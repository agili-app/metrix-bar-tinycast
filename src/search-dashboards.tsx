import {
  Action,
  ActionPanel,
  closeMainWindow,
  Color,
  Form,
  getPreferenceValues,
  Icon,
  type Image,
  Keyboard,
  List,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useMemo, useRef, useState } from "react";

import { SettingsActions, showMetrixErrorToast } from "./components/settings-actions";
import { dashboardIconSource } from "./lib/dashboard-icons";
import {
  type DashboardFilter,
  dashboardKeywords,
  dashboardSubtitle,
  filterAndGroupDashboards,
  formatDashboardDetailMarkdown,
  formatTimestamp,
  getEmptyView,
} from "./lib/dashboard-state";
import {
  dashboardDisplayName,
  dashboardSettingsURL,
  dashboardURL,
  openTinycastDeeplink,
  tinycastBatchQuicklinksURL,
  tinycastQuicklinkURL,
} from "./lib/deeplinks";
import {
  actDashboardPanel,
  type ConnectionPreferences,
  type Dashboard,
  type DashboardDetail,
  fetchAppInfo,
  fetchDashboardDetail,
  fetchDashboards,
  fetchGroups,
  type PanelAction,
  patchDashboard,
  refreshAllEnabledDashboards,
  refreshDashboard,
  setDashboardEnabled,
} from "./lib/metrix";
import { useInlineIcons } from "./lib/use-inline-icons";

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

function RenameDashboardForm({
  dashboard,
  preferences,
  onSaved,
}: {
  dashboard: Dashboard;
  preferences: ConnectionPreferences;
  onSaved: () => void;
}) {
  const { pop } = useNavigation();
  const [name, setName] = useState(dashboard.name);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const trimmed = name.trim();
      await patchDashboard(preferences, dashboard.id, { name: trimmed });
      await showToast({
        style: Toast.Style.Success,
        title: trimmed ? "Dashboard Renamed" : "Restored Author Title",
        message: trimmed || dashboard.title || dashboard.id,
      });
      onSaved();
      pop();
    } catch (error) {
      await showMetrixErrorToast("Could Not Rename Dashboard", error);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form
      isLoading={isSubmitting}
      navigationTitle={`Rename ${dashboardDisplayName(dashboard)}`}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Name" icon={Icon.Check} onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="name"
        title="Display Name"
        placeholder="Leave blank to restore author title"
        value={name}
        onChange={setName}
      />
      <Form.Description
        title="Instance"
        text={`${dashboard.dashboard_id} (${dashboard.id}) — Renaming updates only your local label.`}
      />
    </Form>
  );
}

function CreateGroupForm({
  dashboard,
  preferences,
  onSaved,
}: {
  dashboard: Dashboard;
  preferences: ConnectionPreferences;
  onSaved: () => void;
}) {
  const { pop } = useNavigation();
  const [group, setGroup] = useState(dashboard.group ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    if (isSubmitting) return;
    const trimmed = group.trim();
    setIsSubmitting(true);
    try {
      await patchDashboard(preferences, dashboard.id, { group: trimmed });
      await showToast({
        style: Toast.Style.Success,
        title: trimmed ? `Moved to ${trimmed}` : "Cleared Custom Group",
        message: dashboardDisplayName(dashboard),
      });
      onSaved();
      pop();
    } catch (error) {
      await showMetrixErrorToast("Could Not Update Group", error);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Form
      isLoading={isSubmitting}
      navigationTitle={`Move ${dashboardDisplayName(dashboard)}`}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save Group" icon={Icon.Check} onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.TextField
        id="group"
        title="Sidebar Group"
        placeholder="Enter a group name (or leave blank to clear)"
        value={group}
        onChange={setGroup}
      />
    </Form>
  );
}

function DashboardDetailPane({
  dashboard,
  detail,
  detailError,
  isLoading,
}: {
  dashboard: Dashboard;
  detail?: DashboardDetail;
  detailError?: Error;
  isLoading: boolean;
}) {
  const updatedAt = formatTimestamp(detail?.updated_at);
  return (
    <List.Item.Detail
      isLoading={isLoading}
      markdown={formatDashboardDetailMarkdown(dashboard, detail, detailError)}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.Label title="Status" text={dashboard.enabled ? dashboard.status : "disabled"} />
          <List.Item.Detail.Metadata.Label title="Dashboard ID" text={dashboard.dashboard_id} />
          {dashboard.id !== dashboard.dashboard_id && (
            <List.Item.Detail.Metadata.Label title="Instance ID" text={dashboard.id} />
          )}
          {dashboard.version && <List.Item.Detail.Metadata.Label title="Version" text={`v${dashboard.version}`} />}
          {dashboard.group && <List.Item.Detail.Metadata.Label title="Group" text={dashboard.group} />}
          {dashboard.category && <List.Item.Detail.Metadata.Label title="Category" text={dashboard.category} />}
          {dashboard.disabled_reason && (
            <List.Item.Detail.Metadata.Label title="Disabled Reason" text={dashboard.disabled_reason} />
          )}
          {updatedAt && <List.Item.Detail.Metadata.Label title="Updated" text={updatedAt} />}
          {dashboard.update_available && (
            <List.Item.Detail.Metadata.TagList title="Updates">
              <List.Item.Detail.Metadata.TagList.Item
                text={dashboard.update_incompatible ? "Requires Newer App" : "Update Available"}
                color={dashboard.update_incompatible ? Color.Orange : Color.Blue}
              />
            </List.Item.Detail.Metadata.TagList>
          )}
        </List.Item.Detail.Metadata>
      }
    />
  );
}

function CommonActions({
  dashboards,
  preferences,
  refresh,
}: {
  dashboards: readonly Dashboard[];
  preferences: ConnectionPreferences;
  refresh: () => void;
}) {
  const enabledCount = dashboards.filter((dashboard) => dashboard.enabled).length;

  async function handleRefreshAll() {
    const toast = await showToast({ style: Toast.Style.Animated, title: "Refreshing All Dashboards…" });
    try {
      const result = await refreshAllEnabledDashboards(preferences);
      if (result.total === 0) {
        toast.style = Toast.Style.Success;
        toast.title = "No Enabled Dashboards";
        return;
      }
      toast.style = result.failed > 0 ? Toast.Style.Failure : Toast.Style.Success;
      toast.title =
        result.failed > 0
          ? `Refreshed ${result.refreshed} of ${result.total} Dashboards`
          : `Refreshed ${result.refreshed} ${result.refreshed === 1 ? "Dashboard" : "Dashboards"}`;
      refresh();
    } catch (error) {
      await showMetrixErrorToast("Could Not Refresh Dashboards", error);
    }
  }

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
        title="Refresh List"
        icon={Icon.ArrowClockwise}
        shortcut={Keyboard.Shortcut.Common.Refresh}
        onAction={refresh}
      />
      {enabledCount > 0 && (
        <Action title="Refresh All Dashboards" icon={Icon.ArrowsContract} onAction={handleRefreshAll} />
      )}
      <SettingsActions />
    </ActionPanel.Section>
  );
}

function DashboardActions({
  dashboard,
  dashboards,
  groups,
  isPlus,
  icon,
  preferences,
  isShowingDetail,
  onToggleDetail,
  refresh,
}: {
  dashboard: Dashboard;
  dashboards: readonly Dashboard[];
  groups: readonly string[];
  isPlus: boolean;
  icon: Image.ImageLike;
  preferences: ConnectionPreferences;
  isShowingDetail: boolean;
  onToggleDetail: () => void;
  refresh: () => void;
}) {
  const displayName = dashboardDisplayName(dashboard);
  const url = dashboardURL(dashboard);

  async function runPanelAction(action: PanelAction, label: string, shouldCloseLauncher: boolean) {
    try {
      const state = await actDashboardPanel(preferences, dashboard.id, action);
      if (shouldCloseLauncher && state.open) {
        await closeMainWindow();
      } else {
        await showToast({
          style: Toast.Style.Success,
          title: state.open ? `${label}: ${displayName}` : `Closed ${displayName}`,
        });
      }
    } catch (error) {
      await showMetrixErrorToast(`Could Not ${label}`, error);
    }
  }

  async function handleRefreshDashboard() {
    try {
      await refreshDashboard(preferences, dashboard.id);
      await showToast({ style: Toast.Style.Success, title: "Dashboard Refresh Queued", message: displayName });
      refresh();
    } catch (error) {
      await showMetrixErrorToast("Could Not Refresh Dashboard", error);
    }
  }

  async function handleToggleEnabled() {
    const nextEnabled = !dashboard.enabled;
    try {
      await setDashboardEnabled(preferences, dashboard.id, nextEnabled);
      await showToast({
        style: Toast.Style.Success,
        title: nextEnabled ? "Dashboard Enabled" : "Dashboard Disabled",
        message: displayName,
      });
      refresh();
    } catch (error) {
      await showMetrixErrorToast(nextEnabled ? "Could Not Enable Dashboard" : "Could Not Disable Dashboard", error);
    }
  }

  async function handleTogglePin() {
    const nextPinned = !dashboard.pinned;
    try {
      await patchDashboard(preferences, dashboard.id, { pinned: nextPinned });
      await showToast({
        style: Toast.Style.Success,
        title: nextPinned ? "Pinned to Sidebar" : "Unpinned from Sidebar",
        message: displayName,
      });
      refresh();
    } catch (error) {
      await showMetrixErrorToast("Could Not Update Pin State", error);
    }
  }

  async function handleSetGroup(group: string) {
    try {
      await patchDashboard(preferences, dashboard.id, { group });
      await showToast({
        style: Toast.Style.Success,
        title: group ? `Moved to ${group}` : "Cleared Custom Group",
        message: displayName,
      });
      refresh();
    } catch (error) {
      await showMetrixErrorToast("Could Not Update Group", error);
    }
  }

  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.Open
          title={dashboard.enabled ? "Open Panel" : "Open Dashboard Settings"}
          icon={dashboard.enabled ? icon : Icon.Gear}
          target={url}
        />
        {dashboard.enabled ? (
          <Action.Open title="Open Dashboard Settings" icon={Icon.Gear} target={dashboardSettingsURL(dashboard.id)} />
        ) : (
          <Action title="Enable Dashboard" icon={Icon.CheckCircle} onAction={handleToggleEnabled} />
        )}
        {dashboard.enabled && (
          <>
            <ActionPanel.Submenu title="Panel Actions" icon={Icon.AppWindow}>
              <Action
                title="Open in Window"
                icon={Icon.Window}
                onAction={() => runPanelAction("window", "Open in Window", true)}
              />
              <Action
                title="Toggle Panel"
                icon={Icon.Switch}
                onAction={() => runPanelAction("toggle", "Toggle Panel", true)}
              />
              <Action
                title="Close Panel"
                icon={Icon.XMarkCircle}
                onAction={() => runPanelAction("close", "Close Panel", false)}
              />
              <Action
                title="Open in Full Screen"
                icon={Icon.Maximize}
                onAction={() => runPanelAction("fullscreen", "Open in Full Screen", true)}
              />
              {isPlus && (
                <Action
                  title="Launch Standalone App"
                  icon={Icon.AppWindowSidebarLeft}
                  onAction={() => runPanelAction("app", "Launch Standalone App", true)}
                />
              )}
            </ActionPanel.Submenu>
            <Action
              title="Refresh Dashboard"
              icon={Icon.RotateClockwise}
              shortcut={{ modifiers: ["cmd", "shift"], key: "r" }}
              onAction={handleRefreshDashboard}
            />
          </>
        )}
        <Action
          title={isShowingDetail ? "Hide Details" : "Show Details"}
          icon={Icon.Sidebar}
          shortcut={{ modifiers: ["cmd"], key: "d" }}
          onAction={onToggleDetail}
        />
        {dashboard.enabled && (
          <>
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
        <Action
          title={dashboard.pinned ? "Unpin Dashboard" : "Pin Dashboard"}
          icon={Icon.Pin}
          shortcut={Keyboard.Shortcut.Common.Pin}
          onAction={handleTogglePin}
        />
        <ActionPanel.Submenu title="Manage Dashboard" icon={Icon.Pencil}>
          <Action.Push
            title="Rename Dashboard…"
            icon={Icon.Pencil}
            shortcut={Keyboard.Shortcut.Common.Edit}
            target={<RenameDashboardForm dashboard={dashboard} preferences={preferences} onSaved={refresh} />}
          />
          <ActionPanel.Submenu title="Move to Group" icon={Icon.Folder}>
            {groups.map((group) => (
              <Action
                key={group}
                title={group}
                icon={dashboard.group === group ? Icon.Check : Icon.Folder}
                onAction={() => handleSetGroup(group)}
              />
            ))}
            <Action.Push
              title="New Group…"
              icon={Icon.Plus}
              target={<CreateGroupForm dashboard={dashboard} preferences={preferences} onSaved={refresh} />}
            />
            {dashboard.group && (
              <Action title="Clear Group" icon={Icon.XMarkCircle} onAction={() => handleSetGroup("")} />
            )}
          </ActionPanel.Submenu>
          {dashboard.enabled && (
            <Action title="Disable Dashboard" icon={Icon.MinusCircle} onAction={handleToggleEnabled} />
          )}
        </ActionPanel.Submenu>
      </ActionPanel.Section>
      <CommonActions dashboards={dashboards} preferences={preferences} refresh={refresh} />
    </ActionPanel>
  );
}

function dashboardAccessories(
  dashboard: Dashboard,
  isShowingDetail: boolean,
  isPinnedSection: boolean,
): List.Item.Accessory[] {
  if (isShowingDetail) return [];
  const accessories: List.Item.Accessory[] = [];
  if (!isPinnedSection && dashboard.pinned) {
    accessories.push({ icon: Icon.Pin, tooltip: "Pinned" });
  }
  if (!dashboard.enabled) {
    accessories.push({ tag: "Disabled", tooltip: dashboard.disabled_reason });
  } else if (dashboard.status === "error") {
    accessories.push({ tag: { value: "Error", color: Color.Red }, tooltip: "Dashboard reported an error" });
  }
  if (dashboard.update_available) {
    accessories.push({
      tag: {
        value: dashboard.update_incompatible ? "App Update" : "Update",
        color: dashboard.update_incompatible ? Color.Orange : Color.Blue,
      },
      tooltip: dashboard.update_incompatible ? "Update requires a newer Metrix.Bar version" : "Update available",
    });
  }
  return accessories;
}

export default function SearchDashboards() {
  const preferences = getPreferenceValues<Preferences>();
  const { apiUrl, apiToken } = preferences;
  const [filter, setFilter] = useState<DashboardFilter>("all");
  const [isShowingDetail, setIsShowingDetail] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const abortable = useRef<AbortController | null>(null);
  const state = usePromise(
    (url: string, token: string) => fetchDashboards({ apiUrl: url, apiToken: token }, abortable.current?.signal),
    [apiUrl, apiToken],
    { abortable, onError: () => undefined },
  );
  const { data: dashboards = [], error, isLoading, revalidate } = state;

  const appInfoState = usePromise(
    (url: string, token: string) => fetchAppInfo({ apiUrl: url, apiToken: token }),
    [apiUrl, apiToken],
    { onError: () => undefined },
  );
  const groupsState = usePromise(
    (url: string, token: string) => fetchGroups({ apiUrl: url, apiToken: token }),
    [apiUrl, apiToken],
    { onError: () => undefined },
  );

  const detailAbortable = useRef<AbortController | null>(null);
  const detailState = usePromise(
    (url: string, token: string, id: string) =>
      fetchDashboardDetail({ apiUrl: url, apiToken: token }, id, detailAbortable.current?.signal),
    [apiUrl, apiToken, selectedId ?? ""],
    { execute: isShowingDetail && Boolean(selectedId), abortable: detailAbortable, onError: () => undefined },
  );

  const rawIcons = useMemo(() => dashboards.map((dashboard) => dashboard.icon), [dashboards]);
  const inlineIcons = useInlineIcons(rawIcons);

  const groupNames = useMemo(() => {
    const names = new Set<string>();
    for (const group of groupsState.data ?? []) {
      if (group.name.trim()) names.add(group.name.trim());
    }
    for (const dashboard of dashboards) {
      if (dashboard.group?.trim()) names.add(dashboard.group.trim());
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }, [dashboards, groupsState.data]);

  const hasUpdates = useMemo(() => dashboards.some((dashboard) => dashboard.update_available), [dashboards]);
  const sections = useMemo(() => filterAndGroupDashboards(dashboards, filter), [dashboards, filter]);

  const refreshAll = () => {
    void revalidate();
    void groupsState.revalidate();
    if (isShowingDetail && selectedId) {
      void detailState.revalidate();
    }
  };

  return (
    <List
      isLoading={isLoading}
      isShowingDetail={isShowingDetail}
      onSelectionChange={(id) => setSelectedId(id)}
      searchBarPlaceholder="Search dashboards by name, group, or ID…"
      searchBarAccessory={
        <List.Dropdown
          tooltip="Filter Dashboards"
          value={filter}
          onChange={(value) => setFilter(value as DashboardFilter)}
        >
          <List.Dropdown.Item title="All Dashboards" value="all" />
          <List.Dropdown.Item title="Enabled" value="enabled" />
          <List.Dropdown.Item title="Disabled" value="disabled" />
          {hasUpdates && <List.Dropdown.Item title="Updates Available" value="updates" />}
          {groupNames.length > 0 && (
            <List.Dropdown.Section title="Groups">
              {groupNames.map((group) => (
                <List.Dropdown.Item key={group} title={group} value={`group:${group}`} />
              ))}
            </List.Dropdown.Section>
          )}
        </List.Dropdown>
      }
    >
      <List.EmptyView
        icon={!isLoading && error ? Icon.ExclamationMark : Icon.AppWindowGrid3x3}
        {...getEmptyView(state)}
        actions={
          <ActionPanel>
            <CommonActions dashboards={dashboards} preferences={preferences} refresh={refreshAll} />
          </ActionPanel>
        }
      />
      {sections.map((section) => (
        <List.Section key={section.id} title={section.title}>
          {section.items.map((dashboard) => {
            const source = dashboardIconSource(dashboard.icon, inlineIcons);
            const icon: Image.ImageLike = source ? { source, fallback: Icon.AppWindow } : Icon.AppWindow;
            const isSelected = selectedId === dashboard.id;
            return (
              <List.Item
                key={dashboard.id}
                id={dashboard.id}
                title={dashboardDisplayName(dashboard)}
                subtitle={isShowingDetail ? undefined : dashboardSubtitle(dashboard)}
                icon={icon}
                keywords={dashboardKeywords(dashboard)}
                accessories={dashboardAccessories(dashboard, isShowingDetail, section.isPinnedSection)}
                detail={
                  isShowingDetail ? (
                    <DashboardDetailPane
                      dashboard={dashboard}
                      detail={isSelected ? detailState.data : undefined}
                      detailError={isSelected ? detailState.error : undefined}
                      isLoading={isSelected && detailState.isLoading}
                    />
                  ) : undefined
                }
                actions={
                  <DashboardActions
                    dashboard={dashboard}
                    dashboards={dashboards}
                    groups={groupNames}
                    isPlus={Boolean(appInfoState.data?.plus)}
                    icon={icon}
                    preferences={preferences}
                    isShowingDetail={isShowingDetail}
                    onToggleDetail={() => setIsShowingDetail((showing) => !showing)}
                    refresh={refreshAll}
                  />
                }
              />
            );
          })}
        </List.Section>
      ))}
    </List>
  );
}
