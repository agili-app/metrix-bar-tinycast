import { isDashboardID } from "./deeplinks";

const LOCAL_TIMEOUT_MS = 5_000;
const NETWORK_TIMEOUT_MS = 15_000;
const REGISTRY_REFRESH_TIMEOUT_MS = 30_000;

export interface ConnectionPreferences {
  apiUrl: string;
  apiToken: string;
}

export type DashboardStatus = "idle" | "loading" | "ok" | "error" | (string & {});

export interface Dashboard {
  id: string;
  dashboard_id: string;
  name: string;
  title?: string;
  icon?: string;
  description?: string;
  category?: string;
  group?: string;
  pinned: boolean;
  enabled: boolean;
  disabled_reason?: string;
  status: DashboardStatus;
  protocol_version: string;
  version?: string;
  docs?: string;
  etag?: string;
  homepage?: string;
  license?: string;
  min_app_version?: string;
  revision?: number;
  update_available?: boolean;
  update_incompatible?: boolean;
}

export interface DashboardDetail {
  id: string;
  status: DashboardStatus;
  updated_at: string;
  revision: number;
  error?: string;
  widget_error?: string;
  docs?: string;
}

export type PanelAction = "open" | "close" | "toggle" | "window" | "fullscreen" | "app";

export interface PanelState {
  id: string;
  open: boolean;
  mode: string | null;
  source: string | null;
  full_screen: boolean;
  always_on_top: boolean;
  always_on_top_supported: boolean;
  always_on_top_effective: boolean | null;
}

export interface AppInfo {
  platform: string;
  arch: string;
  build_kind: string;
  plus: boolean;
  free_dashboard_limit: number;
  protocol_version: string;
  version?: string;
}

export interface GroupSummary {
  name: string;
  dashboard_ids: string[];
}

export interface RegistryInstallation {
  id: string;
  name: string;
  status: string;
  update_available: boolean;
  version: string;
}

export interface RegistryEntry {
  id: string;
  name: string;
  status: string;
  version: string;
  installed: RegistryInstallation[];
  incompatible?: boolean;
  category?: string;
  description?: string;
  homepage?: string;
  icon?: string;
  license?: string;
  min_app_version?: string;
}

export interface RegistrySummary {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  builtin: boolean;
  cached: boolean;
  refreshing: boolean;
  last_check: string | null;
  error: string;
  entry_count: number;
  entries?: RegistryEntry[];
}

export interface InboxAuth {
  mode: string;
  header?: string;
}

export interface InboxSummary {
  id: string;
  name: string;
  address: string;
  paused: boolean;
  auth: InboxAuth;
  message_count: number;
  last_received_at: number | null;
  secret_fingerprint: string;
  secret_available: boolean;
  webhook_url: string | null;
  used_by: string[];
}

export interface InboxDetail extends InboxSummary {
  secret: string | null;
}

export interface InboxMessage {
  seq: number;
  inbox_id: string;
  source: string;
  received_at: number;
  size: number;
  subject: string;
  sender: string;
}

export interface InboxAddress {
  address: string;
  name?: string;
}

export interface InboxAttachment {
  name?: string;
  size: number;
  type: string;
}

export interface InboxParsed {
  subject: string;
  from: InboxAddress[];
  to: InboxAddress[];
  cc: InboxAddress[];
  text: string;
  attachments: InboxAttachment[];
  date?: number;
  truncated?: boolean;
}

export interface InboxParsedMessage extends InboxMessage {
  parsed: InboxParsed;
}

export type DashboardPatch = { name: string } | { pinned: boolean } | { group: string };

export type ConnectionErrorKind =
  | "configuration"
  | "authentication"
  | "subscription"
  | "account"
  | "conflict"
  | "not_found"
  | "rate_limit"
  | "unavailable"
  | "timeout"
  | "response";

export class MetrixError extends Error {
  constructor(
    public readonly kind: ConnectionErrorKind,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "MetrixError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean>;
  body?: unknown;
  expectedStatuses?: readonly number[];
  timeoutMs?: number;
  signal?: AbortSignal;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === "string";
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === "boolean";
}

function isOptionalNumber(value: unknown): boolean {
  return value === undefined || (typeof value === "number" && Number.isFinite(value));
}

function isNullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function isNullableNumber(value: unknown): boolean {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function endpointURL(raw: string, path: string, query?: Record<string, string | number | boolean>): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new MetrixError("configuration", "Enter the local API base URL from Metrix.Bar’s Agent settings.");
  }
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new MetrixError("configuration", "Use an HTTP loopback base URL, such as http://127.0.0.1:6387.");
  }
  url.pathname = path;
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }
  }
  return url;
}

function validatedToken(raw: string): string {
  const token = raw.trim();
  if (!token || /[\r\n]/u.test(token)) {
    throw new MetrixError("configuration", "Enter the API token from Metrix.Bar’s Agent settings.");
  }
  return token;
}

function parseProblemCode(body: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    if (isRecord(parsed) && typeof parsed.code === "string" && /^[a-z0-9_]{1,64}$/u.test(parsed.code)) {
      return parsed.code;
    }
  } catch {
    // Response bodies may contain private data; ignore unparseable bodies.
  }
  return undefined;
}

const ACCOUNT_ERROR_CODES = new Set([
  "account_session_expired",
  "email_verification_required",
  "device_not_active",
  "device_verification_failed",
  "account_closed",
]);

function mapStatusError(status: number, body: string): MetrixError {
  const code = parseProblemCode(body);
  if (status === 401) {
    return new MetrixError(
      "authentication",
      "Check the API token in extension preferences and Metrix.Bar’s Agent settings.",
      code,
    );
  }
  if (status === 403) {
    if (code === "subscription_required") {
      return new MetrixError(
        "subscription",
        "This action requires Metrix.Bar Plus or exceeded the Free plan limit. Open Account settings in Metrix.Bar.",
        code,
      );
    }
    if (code && ACCOUNT_ERROR_CODES.has(code)) {
      return new MetrixError(
        "account",
        "Check your Metrix.Bar Plus account status in Metrix.Bar’s Account settings.",
        code,
      );
    }
    return new MetrixError(
      "authentication",
      "Check the API token in extension preferences and Metrix.Bar’s Agent settings.",
      code,
    );
  }
  if (status === 410) {
    return new MetrixError(
      "account",
      "Your Metrix.Bar Plus account is closed. Open Account settings in Metrix.Bar.",
      code,
    );
  }
  if (status === 404) {
    return new MetrixError("not_found", "The requested item was not found in Metrix.Bar. Refresh and try again.", code);
  }
  if (status === 409) {
    if (code === "panel_unavailable") {
      return new MetrixError("conflict", "This dashboard does not provide an interactive panel.", code);
    }
    if (code === "desktop_app_unavailable") {
      return new MetrixError(
        "conflict",
        "Enable standalone desktop app mode for this dashboard in Metrix.Bar settings (Plus).",
        code,
      );
    }
    if (code === "dashboard_disabled") {
      return new MetrixError("conflict", "This dashboard is disabled. Enable it first and try again.", code);
    }
    if (code === "registry_disabled") {
      return new MetrixError(
        "conflict",
        "This registry is disabled. Enable it in Metrix.Bar’s Registries settings.",
        code,
      );
    }
    return new MetrixError(
      "conflict",
      "Metrix.Bar could not complete this action right now. Refresh and try again.",
      code,
    );
  }
  if (status === 429) {
    return new MetrixError("rate_limit", "Too many requests to Metrix.Bar. Wait a moment and try again.", code);
  }
  if (status === 503) {
    return new MetrixError("unavailable", "Metrix.Bar service is temporarily unavailable. Try again shortly.", code);
  }
  if (status === 504) {
    return new MetrixError("timeout", "Metrix.Bar timed out while completing the request. Try again.", code);
  }
  return new MetrixError(
    "response",
    "The local API could not complete the request. Check the API URL and try again.",
    code,
  );
}

// Tinycast's fetch bridge checks signal.aborted only before and after the native call, so race against abort events.
function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    promise.catch(() => undefined);
    return Promise.reject(signal.reason);
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort);
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

function matchesEndpoint(responseUrl: string, expected: URL): boolean {
  if (!responseUrl) return true;
  try {
    return new URL(responseUrl).href === expected.href;
  } catch {
    return false;
  }
}

async function sendRequest(
  preferences: ConnectionPreferences,
  options: RequestOptions,
): Promise<{ status: number; body: string }> {
  const url = endpointURL(preferences.apiUrl, options.path, options.query);
  const token = validatedToken(preferences.apiToken);
  if (options.signal?.aborted) throw options.signal.reason;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? LOCAL_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort(options.signal?.reason);
  options.signal?.addEventListener("abort", onExternalAbort);

  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  let serializedBody: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    serializedBody = JSON.stringify(options.body);
  }

  try {
    const response = await raceAbort(
      fetch(url, {
        method: options.method ?? "GET",
        headers,
        body: serializedBody,
        redirect: "manual",
        signal: controller.signal,
      }),
      controller.signal,
    );
    if (!matchesEndpoint(response.url, url)) {
      throw new MetrixError(
        "response",
        "The local API could not complete the request. Check the API URL and try again.",
      );
    }
    const body = response.status === 204 ? "" : await raceAbort(response.text(), controller.signal);
    const expected = options.expectedStatuses ?? [200];
    if (!expected.includes(response.status)) {
      throw mapStatusError(response.status, body);
    }
    return { status: response.status, body };
  } catch (error) {
    if (options.signal?.aborted) throw options.signal.reason;
    if (timedOut) throw new MetrixError("timeout", "Metrix.Bar took too long to respond. Try again.");
    if (error instanceof MetrixError) throw error;
    throw new MetrixError("unavailable", "Open Metrix.Bar and check that its local API is enabled in Agent settings.");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onExternalAbort);
  }
}

function parseJSON<T>(body: string, guard: (value: unknown) => value is T, errorMessage: string): T {
  try {
    const parsed: unknown = JSON.parse(body);
    if (guard(parsed)) return parsed;
  } catch {
    // Response bodies may contain private data; show only a fixed diagnostic.
  }
  throw new MetrixError("response", errorMessage);
}

function isDashboard(value: unknown): value is Dashboard {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isDashboardID(value.id) &&
    typeof value.dashboard_id === "string" &&
    typeof value.name === "string" &&
    typeof value.enabled === "boolean" &&
    typeof value.pinned === "boolean" &&
    typeof value.status === "string" &&
    typeof value.protocol_version === "string" &&
    isOptionalString(value.title) &&
    isOptionalString(value.icon) &&
    isOptionalString(value.description) &&
    isOptionalString(value.category) &&
    isOptionalString(value.group) &&
    isOptionalString(value.disabled_reason) &&
    isOptionalString(value.docs) &&
    isOptionalString(value.etag) &&
    isOptionalString(value.homepage) &&
    isOptionalString(value.license) &&
    isOptionalString(value.min_app_version) &&
    isOptionalNumber(value.revision) &&
    isOptionalBoolean(value.update_available) &&
    isOptionalBoolean(value.update_incompatible) &&
    isOptionalString(value.version)
  );
}

function isDashboardDetail(value: unknown): value is DashboardDetail {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isDashboardID(value.id) &&
    typeof value.status === "string" &&
    typeof value.updated_at === "string" &&
    typeof value.revision === "number" &&
    Number.isFinite(value.revision) &&
    isOptionalString(value.error) &&
    isOptionalString(value.widget_error) &&
    isOptionalString(value.docs)
  );
}

function isPanelState(value: unknown): value is PanelState {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.open === "boolean" &&
    isNullableString(value.mode) &&
    isNullableString(value.source) &&
    typeof value.full_screen === "boolean" &&
    typeof value.always_on_top === "boolean" &&
    typeof value.always_on_top_supported === "boolean" &&
    (value.always_on_top_effective === null || typeof value.always_on_top_effective === "boolean")
  );
}

function isAppInfo(value: unknown): value is AppInfo {
  if (!isRecord(value)) return false;
  return (
    typeof value.platform === "string" &&
    typeof value.arch === "string" &&
    typeof value.build_kind === "string" &&
    typeof value.plus === "boolean" &&
    typeof value.free_dashboard_limit === "number" &&
    Number.isFinite(value.free_dashboard_limit) &&
    typeof value.protocol_version === "string" &&
    isOptionalString(value.version)
  );
}

function isGroupSummary(value: unknown): value is GroupSummary {
  return isRecord(value) && typeof value.name === "string" && isStringArray(value.dashboard_ids);
}

function isRegistryInstallation(value: unknown): value is RegistryInstallation {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    isDashboardID(value.id) &&
    typeof value.name === "string" &&
    typeof value.status === "string" &&
    typeof value.update_available === "boolean" &&
    typeof value.version === "string"
  );
}

function isRegistryEntry(value: unknown): value is RegistryEntry {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.status === "string" &&
    typeof value.version === "string" &&
    Array.isArray(value.installed) &&
    value.installed.every(isRegistryInstallation) &&
    isOptionalBoolean(value.incompatible) &&
    isOptionalString(value.category) &&
    isOptionalString(value.description) &&
    isOptionalString(value.homepage) &&
    isOptionalString(value.icon) &&
    isOptionalString(value.license) &&
    isOptionalString(value.min_app_version)
  );
}

function isRegistrySummary(value: unknown): value is RegistrySummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.url === "string" &&
    typeof value.enabled === "boolean" &&
    typeof value.builtin === "boolean" &&
    typeof value.cached === "boolean" &&
    typeof value.refreshing === "boolean" &&
    isNullableString(value.last_check) &&
    typeof value.error === "string" &&
    typeof value.entry_count === "number" &&
    Number.isFinite(value.entry_count) &&
    (value.entries === undefined || (Array.isArray(value.entries) && value.entries.every(isRegistryEntry)))
  );
}

function isInboxAuth(value: unknown): value is InboxAuth {
  return isRecord(value) && typeof value.mode === "string" && isOptionalString(value.header);
}

function isInboxSummary(value: unknown): value is InboxSummary {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.address === "string" &&
    typeof value.paused === "boolean" &&
    isInboxAuth(value.auth) &&
    typeof value.message_count === "number" &&
    Number.isFinite(value.message_count) &&
    isNullableNumber(value.last_received_at) &&
    typeof value.secret_fingerprint === "string" &&
    typeof value.secret_available === "boolean" &&
    isNullableString(value.webhook_url) &&
    isStringArray(value.used_by)
  );
}

function isInboxDetail(value: unknown): value is InboxDetail {
  return isInboxSummary(value) && isRecord(value) && isNullableString(value.secret);
}

function isInboxMessage(value: unknown): value is InboxMessage {
  return (
    isRecord(value) &&
    typeof value.seq === "number" &&
    Number.isFinite(value.seq) &&
    typeof value.inbox_id === "string" &&
    typeof value.source === "string" &&
    typeof value.received_at === "number" &&
    Number.isFinite(value.received_at) &&
    typeof value.size === "number" &&
    Number.isFinite(value.size) &&
    typeof value.subject === "string" &&
    typeof value.sender === "string"
  );
}

function isInboxAddress(value: unknown): value is InboxAddress {
  return isRecord(value) && typeof value.address === "string" && isOptionalString(value.name);
}

function isInboxAttachment(value: unknown): value is InboxAttachment {
  return (
    isRecord(value) &&
    isOptionalString(value.name) &&
    typeof value.size === "number" &&
    Number.isFinite(value.size) &&
    typeof value.type === "string"
  );
}

function isInboxParsed(value: unknown): value is InboxParsed {
  return (
    isRecord(value) &&
    typeof value.subject === "string" &&
    Array.isArray(value.from) &&
    value.from.every(isInboxAddress) &&
    Array.isArray(value.to) &&
    value.to.every(isInboxAddress) &&
    Array.isArray(value.cc) &&
    value.cc.every(isInboxAddress) &&
    typeof value.text === "string" &&
    Array.isArray(value.attachments) &&
    value.attachments.every(isInboxAttachment) &&
    isOptionalNumber(value.date) &&
    isOptionalBoolean(value.truncated)
  );
}

function isInboxParsedMessage(value: unknown): value is InboxParsedMessage {
  return isInboxMessage(value) && isRecord(value) && isInboxParsed(value.parsed);
}

function assertDashboardID(id: string): string {
  if (!isDashboardID(id)) {
    throw new MetrixError("configuration", "Invalid dashboard ID.");
  }
  return encodeURIComponent(id);
}

export async function fetchAppInfo(preferences: ConnectionPreferences, signal?: AbortSignal): Promise<AppInfo> {
  const { body } = await sendRequest(preferences, { path: "/v0/app", signal });
  return parseJSON(body, isAppInfo, "Metrix.Bar returned invalid app metadata. Update the app and try again.");
}

export async function fetchDashboards(preferences: ConnectionPreferences, signal?: AbortSignal): Promise<Dashboard[]> {
  const { body } = await sendRequest(preferences, { path: "/v0/dashboards", signal });
  const result = parseJSON(
    body,
    (value): value is { dashboards: Dashboard[] } =>
      isRecord(value) && Array.isArray(value.dashboards) && value.dashboards.every(isDashboard),
    "Metrix.Bar returned an invalid dashboard list. Update the app and try again.",
  );
  return result.dashboards;
}

export async function fetchDashboardDetail(
  preferences: ConnectionPreferences,
  id: string,
  signal?: AbortSignal,
): Promise<DashboardDetail> {
  const { body } = await sendRequest(preferences, { path: `/v0/dashboards/${assertDashboardID(id)}`, signal });
  return parseJSON(body, isDashboardDetail, "Metrix.Bar returned an invalid dashboard snapshot.");
}

export async function actDashboardPanel(
  preferences: ConnectionPreferences,
  id: string,
  action: PanelAction,
  signal?: AbortSignal,
): Promise<PanelState> {
  const { body } = await sendRequest(preferences, {
    method: "POST",
    path: `/v0/dashboards/${assertDashboardID(id)}/panel`,
    body: { action },
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  return parseJSON(body, isPanelState, "Metrix.Bar returned an invalid panel state.");
}

export async function refreshDashboard(
  preferences: ConnectionPreferences,
  id: string,
  signal?: AbortSignal,
): Promise<void> {
  await sendRequest(preferences, {
    method: "POST",
    path: `/v0/dashboards/${assertDashboardID(id)}/refresh`,
    expectedStatuses: [200, 202, 204],
    signal,
  });
}

export async function refreshAllEnabledDashboards(
  preferences: ConnectionPreferences,
  signal?: AbortSignal,
): Promise<{ refreshed: number; failed: number; total: number }> {
  const dashboards = await fetchDashboards(preferences, signal);
  const enabled = dashboards.filter((dashboard) => dashboard.enabled);
  if (enabled.length === 0) return { refreshed: 0, failed: 0, total: 0 };

  const results = await Promise.allSettled(
    enabled.map((dashboard) => refreshDashboard(preferences, dashboard.id, signal)),
  );
  let refreshed = 0;
  let failed = 0;
  for (const result of results) {
    if (result.status === "fulfilled") refreshed += 1;
    else failed += 1;
  }
  return { refreshed, failed, total: enabled.length };
}

export async function setDashboardEnabled(
  preferences: ConnectionPreferences,
  id: string,
  enabled: boolean,
  signal?: AbortSignal,
): Promise<Dashboard> {
  const { body } = await sendRequest(preferences, {
    method: "PUT",
    path: `/v0/dashboards/${assertDashboardID(id)}/enabled`,
    body: { enabled },
    signal,
  });
  return parseJSON(body, isDashboard, "Metrix.Bar returned an invalid dashboard summary.");
}

export async function patchDashboard(
  preferences: ConnectionPreferences,
  id: string,
  patch: DashboardPatch,
  signal?: AbortSignal,
): Promise<Dashboard> {
  const { body } = await sendRequest(preferences, {
    method: "PATCH",
    path: `/v0/dashboards/${assertDashboardID(id)}`,
    body: patch,
    signal,
  });
  return parseJSON(body, isDashboard, "Metrix.Bar returned an invalid dashboard summary.");
}

export async function fetchGroups(preferences: ConnectionPreferences, signal?: AbortSignal): Promise<GroupSummary[]> {
  const { body } = await sendRequest(preferences, { path: "/v0/groups", signal });
  const result = parseJSON(
    body,
    (value): value is { groups: GroupSummary[] } =>
      isRecord(value) && Array.isArray(value.groups) && value.groups.every(isGroupSummary),
    "Metrix.Bar returned an invalid group list.",
  );
  return result.groups;
}

export async function fetchRegistries(
  preferences: ConnectionPreferences,
  includeEntries = true,
  signal?: AbortSignal,
): Promise<RegistrySummary[]> {
  const { body } = await sendRequest(preferences, {
    path: "/v0/registries",
    query: includeEntries ? { include_entries: true } : undefined,
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  const result = parseJSON(
    body,
    (value): value is { registries: RegistrySummary[] } =>
      isRecord(value) && Array.isArray(value.registries) && value.registries.every(isRegistrySummary),
    "Metrix.Bar returned an invalid registry list.",
  );
  return result.registries;
}

export async function refreshRegistry(
  preferences: ConnectionPreferences,
  registryId: string,
  signal?: AbortSignal,
): Promise<RegistrySummary> {
  const { body } = await sendRequest(preferences, {
    method: "POST",
    path: `/v0/registries/${encodeURIComponent(registryId)}/refresh`,
    timeoutMs: REGISTRY_REFRESH_TIMEOUT_MS,
    signal,
  });
  return parseJSON(body, isRegistrySummary, "Metrix.Bar returned an invalid registry summary.");
}

export async function fetchInboxes(preferences: ConnectionPreferences, signal?: AbortSignal): Promise<InboxSummary[]> {
  const { body } = await sendRequest(preferences, {
    path: "/v0/inboxes",
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  const result = parseJSON(
    body,
    (value): value is { inboxes: InboxSummary[] } =>
      isRecord(value) && Array.isArray(value.inboxes) && value.inboxes.every(isInboxSummary),
    "Metrix.Bar returned an invalid inbox list.",
  );
  return result.inboxes;
}

export async function fetchInboxDetail(
  preferences: ConnectionPreferences,
  inboxId: string,
  signal?: AbortSignal,
): Promise<InboxDetail> {
  const { body } = await sendRequest(preferences, {
    path: `/v0/inboxes/${encodeURIComponent(inboxId)}`,
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  return parseJSON(body, isInboxDetail, "Metrix.Bar returned invalid inbox details.");
}

export async function updateInboxPaused(
  preferences: ConnectionPreferences,
  inboxId: string,
  paused: boolean,
  signal?: AbortSignal,
): Promise<InboxDetail> {
  const { body } = await sendRequest(preferences, {
    method: "PATCH",
    path: `/v0/inboxes/${encodeURIComponent(inboxId)}`,
    body: { paused },
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  return parseJSON(body, isInboxDetail, "Metrix.Bar returned invalid inbox details.");
}

export async function fetchInboxMessages(
  preferences: ConnectionPreferences,
  inboxId: string,
  limit = 50,
  signal?: AbortSignal,
): Promise<InboxMessage[]> {
  const { body } = await sendRequest(preferences, {
    path: `/v0/inboxes/${encodeURIComponent(inboxId)}/messages`,
    query: { limit },
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  const result = parseJSON(
    body,
    (value): value is { messages: InboxMessage[] } =>
      isRecord(value) && Array.isArray(value.messages) && value.messages.every(isInboxMessage),
    "Metrix.Bar returned an invalid inbox message list.",
  );
  return result.messages;
}

export async function fetchInboxMessageDetail(
  preferences: ConnectionPreferences,
  inboxId: string,
  seq: number,
  signal?: AbortSignal,
): Promise<InboxParsedMessage> {
  const { body } = await sendRequest(preferences, {
    path: `/v0/inboxes/${encodeURIComponent(inboxId)}/messages/${seq}`,
    query: { format: "parsed" },
    timeoutMs: NETWORK_TIMEOUT_MS,
    signal,
  });
  return parseJSON(body, isInboxParsedMessage, "Metrix.Bar returned an invalid inbox message.");
}
