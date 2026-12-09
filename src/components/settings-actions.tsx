import { Action, ActionPanel, Icon, open, openExtensionPreferences, showToast, Toast } from "@raycast/api";

import {
  ACCOUNT_SETTINGS_URL,
  AGENT_SETTINGS_URL,
  APP_URL,
  REGISTRIES_SETTINGS_URL,
  SETTINGS_GENERAL_URL,
} from "../lib/deeplinks";
import { MetrixError } from "../lib/metrix";

export async function showMetrixErrorToast(title: string, error: unknown): Promise<void> {
  const isMetrix = error instanceof MetrixError;
  const message = isMetrix
    ? error.message
    : error instanceof Error
      ? error.message
      : "Unexpected error communicating with Metrix.Bar.";

  const primaryAction =
    isMetrix && (error.kind === "subscription" || error.kind === "account")
      ? { title: "Open Account Settings", onAction: () => void open(ACCOUNT_SETTINGS_URL) }
      : isMetrix && (error.kind === "configuration" || error.kind === "authentication")
        ? { title: "Open Preferences", onAction: () => void openExtensionPreferences() }
        : undefined;

  await showToast({
    style: Toast.Style.Failure,
    title,
    message,
    primaryAction,
  });
}

export function SettingsActions() {
  return (
    <>
      <Action.Open title="Open Metrix.Bar" icon="icon.png" target={APP_URL} />
      <ActionPanel.Submenu title="Open Metrix.Bar Settings" icon={Icon.Gear}>
        <Action.Open title="Agent Settings" icon={Icon.Terminal} target={AGENT_SETTINGS_URL} />
        <Action.Open title="Registries Settings" icon={Icon.AppWindowGrid3x3} target={REGISTRIES_SETTINGS_URL} />
        <Action.Open title="Account Settings" icon={Icon.Person} target={ACCOUNT_SETTINGS_URL} />
        <Action.Open title="General Settings" icon={Icon.Gear} target={SETTINGS_GENERAL_URL} />
      </ActionPanel.Submenu>
      <Action title="Extension Preferences" icon={Icon.Gear} onAction={openExtensionPreferences} />
    </>
  );
}
