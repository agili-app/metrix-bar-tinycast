import {
  Action,
  ActionPanel,
  Clipboard,
  Color,
  Detail,
  getPreferenceValues,
  Icon,
  Keyboard,
  List,
  showToast,
  Toast,
} from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useRef, useState } from "react";

import { SettingsActions, showMetrixErrorToast } from "./components/settings-actions";
import {
  formatAddresses,
  formatBytes,
  formatInboxMessageMarkdown,
  formatTimestamp,
  getEmptyView,
} from "./lib/dashboard-state";
import { ACCOUNT_SETTINGS_URL } from "./lib/deeplinks";
import {
  type ConnectionPreferences,
  fetchInboxDetail,
  fetchInboxes,
  fetchInboxMessageDetail,
  fetchInboxMessages,
  type InboxMessage,
  type InboxParsedMessage,
  type InboxSummary,
  MetrixError,
  updateInboxPaused,
} from "./lib/metrix";

const INBOX_EMPTY_COPY = {
  loadingTitle: "Loading Inboxes…",
  emptyTitle: "No Inboxes Created",
  emptyDescription: "Create a Plus Inbox in Metrix.Bar, then refresh this list.",
  noMatchTitle: "No Matching Inboxes",
  noMatchDescription: "Try another inbox name or email address.",
  fallbackErrorTitle: "Could Not Load Inboxes",
  fallbackErrorDescription: "Refresh inboxes and try again.",
};

const MESSAGE_EMPTY_COPY = {
  loadingTitle: "Loading Messages…",
  emptyTitle: "No Messages Yet",
  emptyDescription: "Messages delivered to this inbox will appear here.",
  noMatchTitle: "No Matching Messages",
  noMatchDescription: "Try another subject or sender.",
  fallbackErrorTitle: "Could Not Load Messages",
  fallbackErrorDescription: "Refresh messages and try again.",
};

function MessageDetailView({
  inbox,
  message,
  preferences,
}: {
  inbox: InboxSummary;
  message: InboxMessage;
  preferences: ConnectionPreferences;
}) {
  const abortable = useRef<AbortController | null>(null);
  const { data, error, isLoading, revalidate } = usePromise(
    (url: string, token: string, inboxId: string, seq: number) =>
      fetchInboxMessageDetail({ apiUrl: url, apiToken: token }, inboxId, seq, abortable.current?.signal),
    [preferences.apiUrl, preferences.apiToken, inbox.id, message.seq],
    { abortable, onError: () => undefined },
  );

  const markdown = data
    ? formatInboxMessageMarkdown(data)
    : error
      ? `# ${message.subject || "(No Subject)"}\n\n> Could not load message content: ${error.message}`
      : `# ${message.subject || "(No Subject)"}\n\nLoading message…`;

  const receivedAt = formatTimestamp(data?.received_at ?? message.received_at);

  return (
    <Detail
      isLoading={isLoading}
      navigationTitle={message.subject || "(No Subject)"}
      markdown={markdown}
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label title="Inbox" text={inbox.address} />
          <Detail.Metadata.Label
            title="From"
            text={data?.parsed.from.length ? formatAddresses(data.parsed.from) : message.sender || "Unknown"}
          />
          {data?.parsed.to.length ? <Detail.Metadata.Label title="To" text={formatAddresses(data.parsed.to)} /> : null}
          {receivedAt && <Detail.Metadata.Label title="Received" text={receivedAt} />}
          <Detail.Metadata.Label title="Source" text={message.source} />
          <Detail.Metadata.Label title="Size" text={formatBytes(message.size)} />
        </Detail.Metadata>
      }
      actions={
        <ActionPanel>
          {data?.parsed.text && (
            <Action.CopyToClipboard title="Copy Message Text" icon={Icon.CopyClipboard} content={data.parsed.text} />
          )}
          <Action.CopyToClipboard
            title="Copy Subject"
            icon={Icon.Text}
            content={data?.parsed.subject || message.subject || "(No Subject)"}
          />
          <Action
            title="Refresh Message"
            icon={Icon.ArrowClockwise}
            shortcut={Keyboard.Shortcut.Common.Refresh}
            onAction={revalidate}
          />
          <SettingsActions />
        </ActionPanel>
      }
    />
  );
}

function MessagePreviewDetail({
  message,
  parsed,
  error,
  isLoading,
}: {
  message: InboxMessage;
  parsed?: InboxParsedMessage;
  error?: Error;
  isLoading: boolean;
}) {
  const markdown = parsed
    ? formatInboxMessageMarkdown(parsed)
    : error
      ? `> Could not load message content: ${error.message}`
      : `# ${message.subject || "(No Subject)"}`;
  const receivedAt = formatTimestamp(message.received_at);

  return (
    <List.Item.Detail
      isLoading={isLoading}
      markdown={markdown}
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.Label
            title="From"
            text={parsed?.parsed.from.length ? formatAddresses(parsed.parsed.from) : message.sender || "Unknown"}
          />
          {receivedAt && <List.Item.Detail.Metadata.Label title="Received" text={receivedAt} />}
          <List.Item.Detail.Metadata.Label title="Source" text={message.source} />
          <List.Item.Detail.Metadata.Label title="Size" text={formatBytes(message.size)} />
        </List.Item.Detail.Metadata>
      }
    />
  );
}

function InboxMessagesList({ inbox, preferences }: { inbox: InboxSummary; preferences: ConnectionPreferences }) {
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);
  const listAbortable = useRef<AbortController | null>(null);
  const state = usePromise(
    (url: string, token: string, inboxId: string) =>
      fetchInboxMessages({ apiUrl: url, apiToken: token }, inboxId, 50, listAbortable.current?.signal),
    [preferences.apiUrl, preferences.apiToken, inbox.id],
    { abortable: listAbortable, onError: () => undefined },
  );
  const { data: messages = [], error, isLoading, revalidate } = state;

  const detailAbortable = useRef<AbortController | null>(null);
  const detailState = usePromise(
    (url: string, token: string, inboxId: string, seq: number) =>
      fetchInboxMessageDetail({ apiUrl: url, apiToken: token }, inboxId, seq, detailAbortable.current?.signal),
    [preferences.apiUrl, preferences.apiToken, inbox.id, selectedSeq ?? 0],
    { execute: selectedSeq !== null, abortable: detailAbortable, onError: () => undefined },
  );

  async function handleCopyMessageText(message: InboxMessage, cached?: InboxParsedMessage) {
    try {
      const parsedMessage = cached ?? (await fetchInboxMessageDetail(preferences, inbox.id, message.seq));
      const text = parsedMessage.parsed.text.trim();
      if (!text) {
        await showToast({ style: Toast.Style.Failure, title: "Message Body Is Empty" });
        return;
      }
      await Clipboard.copy(text);
      await showToast({ style: Toast.Style.Success, title: "Copied Message Text" });
    } catch (error) {
      await showMetrixErrorToast("Could Not Copy Message Text", error);
    }
  }

  return (
    <List
      isLoading={isLoading}
      isShowingDetail={messages.length > 0}
      navigationTitle={`${inbox.name} Messages`}
      searchBarPlaceholder="Filter messages by subject or sender…"
      onSelectionChange={(id) => {
        const parsed = id ? Number(id) : Number.NaN;
        setSelectedSeq(Number.isFinite(parsed) ? parsed : null);
      }}
    >
      <List.EmptyView
        icon={!isLoading && error ? Icon.ExclamationMark : Icon.Envelope}
        {...getEmptyView(state, MESSAGE_EMPTY_COPY)}
        actions={
          <ActionPanel>
            <Action
              title="Refresh Messages"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={revalidate}
            />
            <Action.CopyToClipboard title="Copy Email Address" icon={Icon.Envelope} content={inbox.address} />
            <SettingsActions />
          </ActionPanel>
        }
      />
      {messages.map((message) => {
        const isSelected = selectedSeq === message.seq;
        const parsed = isSelected ? detailState.data : undefined;
        return (
          <List.Item
            key={message.seq}
            id={String(message.seq)}
            title={message.subject || "(No Subject)"}
            icon={message.source === "webhook" ? Icon.Link : Icon.Envelope}
            keywords={[message.sender, message.source]}
            detail={
              <MessagePreviewDetail
                message={message}
                parsed={parsed}
                error={isSelected ? detailState.error : undefined}
                isLoading={isSelected && detailState.isLoading}
              />
            }
            actions={
              <ActionPanel>
                <ActionPanel.Section>
                  <Action.Push
                    title="Open Message"
                    icon={Icon.Eye}
                    target={<MessageDetailView inbox={inbox} message={message} preferences={preferences} />}
                  />
                  {parsed?.parsed.text ? (
                    <Action.CopyToClipboard
                      title="Copy Message Text"
                      icon={Icon.CopyClipboard}
                      content={parsed.parsed.text}
                    />
                  ) : (
                    <Action
                      title="Copy Message Text"
                      icon={Icon.CopyClipboard}
                      onAction={() => handleCopyMessageText(message, parsed)}
                    />
                  )}
                  <Action.CopyToClipboard
                    title="Copy Subject"
                    icon={Icon.Text}
                    shortcut={Keyboard.Shortcut.Common.Copy}
                    content={message.subject || "(No Subject)"}
                  />
                  {message.sender && (
                    <Action.CopyToClipboard
                      title="Copy Sender"
                      icon={Icon.Person}
                      shortcut={Keyboard.Shortcut.Common.CopyName}
                      content={message.sender}
                    />
                  )}
                </ActionPanel.Section>
                <ActionPanel.Section>
                  <Action
                    title="Refresh Messages"
                    icon={Icon.ArrowClockwise}
                    shortcut={Keyboard.Shortcut.Common.Refresh}
                    onAction={revalidate}
                  />
                  <SettingsActions />
                </ActionPanel.Section>
              </ActionPanel>
            }
          />
        );
      })}
    </List>
  );
}

function InboxActions({
  inbox,
  preferences,
  refresh,
}: {
  inbox: InboxSummary;
  preferences: ConnectionPreferences;
  refresh: () => void;
}) {
  async function handleCopyWebhookURL() {
    try {
      let webhookUrl = inbox.webhook_url;
      if (!webhookUrl) {
        const detail = await fetchInboxDetail(preferences, inbox.id);
        webhookUrl = detail.webhook_url;
      }
      if (!webhookUrl) {
        await showToast({
          style: Toast.Style.Failure,
          title: "Webhook Secret Not Cached on This Device",
          message: "Open Metrix.Bar to view or rotate this inbox's webhook secret.",
        });
        return;
      }
      await Clipboard.copy(webhookUrl);
      await showToast({ style: Toast.Style.Success, title: "Copied Webhook URL", message: inbox.name });
    } catch (error) {
      await showMetrixErrorToast("Could Not Copy Webhook URL", error);
    }
  }

  async function handleTogglePaused() {
    const nextPaused = !inbox.paused;
    try {
      await updateInboxPaused(preferences, inbox.id, nextPaused);
      await showToast({
        style: Toast.Style.Success,
        title: nextPaused ? "Inbox Paused" : "Inbox Resumed",
        message: inbox.name,
      });
      refresh();
    } catch (error) {
      await showMetrixErrorToast(nextPaused ? "Could Not Pause Inbox" : "Could Not Resume Inbox", error);
    }
  }

  return (
    <ActionPanel>
      <ActionPanel.Section>
        <Action.Push
          title="View Messages"
          icon={Icon.Envelope}
          target={<InboxMessagesList inbox={inbox} preferences={preferences} />}
        />
        <Action.CopyToClipboard title="Copy Email Address" icon={Icon.CopyClipboard} content={inbox.address} />
        <Action
          title="Copy Webhook URL"
          icon={Icon.Link}
          shortcut={Keyboard.Shortcut.Common.Copy}
          onAction={handleCopyWebhookURL}
        />
        <Action
          title={inbox.paused ? "Resume Inbox" : "Pause Inbox"}
          icon={inbox.paused ? Icon.Play : Icon.Pause}
          shortcut={{ modifiers: ["cmd", "shift"], key: "p" }}
          onAction={handleTogglePaused}
        />
      </ActionPanel.Section>
      <ActionPanel.Section>
        <Action
          title="Refresh Inboxes"
          icon={Icon.ArrowClockwise}
          shortcut={Keyboard.Shortcut.Common.Refresh}
          onAction={refresh}
        />
        <SettingsActions />
      </ActionPanel.Section>
    </ActionPanel>
  );
}

export default function SearchInboxes() {
  const preferences = getPreferenceValues<Preferences>();
  const { apiUrl, apiToken } = preferences;
  const abortable = useRef<AbortController | null>(null);

  const state = usePromise(
    (url: string, token: string) => fetchInboxes({ apiUrl: url, apiToken: token }, abortable.current?.signal),
    [apiUrl, apiToken],
    { abortable, onError: () => undefined },
  );
  const { data: inboxes = [], error, isLoading, revalidate } = state;

  const isAccountIssue = error instanceof MetrixError && (error.kind === "subscription" || error.kind === "account");

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search Plus inboxes by name or address…">
      <List.EmptyView
        icon={!isLoading && error ? Icon.ExclamationMark : Icon.Envelope}
        {...getEmptyView(state, INBOX_EMPTY_COPY)}
        actions={
          <ActionPanel>
            {isAccountIssue && (
              <Action.Open title="Open Account Settings" icon={Icon.Person} target={ACCOUNT_SETTINGS_URL} />
            )}
            <Action
              title="Refresh Inboxes"
              icon={Icon.ArrowClockwise}
              shortcut={Keyboard.Shortcut.Common.Refresh}
              onAction={revalidate}
            />
            <SettingsActions />
          </ActionPanel>
        }
      />
      {inboxes.map((inbox) => {
        const accessories: List.Item.Accessory[] = [];
        if (inbox.paused) {
          accessories.push({ tag: { value: "Paused", color: Color.Orange } });
        }
        accessories.push({
          text: `${inbox.message_count} ${inbox.message_count === 1 ? "message" : "messages"}`,
          tooltip: inbox.used_by.length > 0 ? `Bound to ${inbox.used_by.length} dashboard(s)` : undefined,
        });
        return (
          <List.Item
            key={inbox.id}
            id={inbox.id}
            title={inbox.name}
            subtitle={inbox.address}
            icon={inbox.paused ? Icon.Pause : Icon.Envelope}
            keywords={[inbox.id, inbox.address, inbox.auth.mode]}
            accessories={accessories}
            actions={<InboxActions inbox={inbox} preferences={preferences} refresh={revalidate} />}
          />
        );
      })}
    </List>
  );
}
