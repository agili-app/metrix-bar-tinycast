import { isDashboardID } from "./deeplinks";

const REQUEST_TIMEOUT_MS = 5_000;

export interface ConnectionPreferences {
  apiUrl: string;
  apiToken: string;
}

export interface Dashboard {
  id: string;
  title?: string;
  icon?: string;
  enabled: boolean;
  disabled_reason?: string;
}

type ConnectionErrorKind = "configuration" | "authentication" | "unavailable" | "timeout" | "response";

export class MetrixError extends Error {
  constructor(
    public readonly kind: ConnectionErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "MetrixError";
  }
}

function dashboardsEndpoint(raw: string): URL {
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
  url.pathname = "/v0/dashboards";
  return url;
}

function isDashboard(value: unknown): value is Dashboard {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    isDashboardID(item.id) &&
    (item.title === undefined || typeof item.title === "string") &&
    (item.icon === undefined || typeof item.icon === "string") &&
    typeof item.enabled === "boolean" &&
    (item.disabled_reason === undefined || typeof item.disabled_reason === "string")
  );
}

function parseDashboards(body: string): Dashboard[] {
  try {
    const result: unknown = JSON.parse(body);
    if (typeof result === "object" && result !== null && "dashboards" in result) {
      const items: unknown = result.dashboards;
      if (Array.isArray(items) && items.every(isDashboard)) return items;
    }
  } catch {
    // Response bodies may contain private data; show only a fixed diagnostic.
  }
  throw new MetrixError("response", "Metrix.Bar returned an invalid dashboard list. Update the app and try again.");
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

export async function fetchDashboards(preferences: ConnectionPreferences, signal?: AbortSignal): Promise<Dashboard[]> {
  const url = dashboardsEndpoint(preferences.apiUrl);
  const token = preferences.apiToken.trim();
  if (!token || /[\r\n]/u.test(token)) {
    throw new MetrixError("configuration", "Enter the API token from Metrix.Bar’s Agent settings.");
  }
  if (signal?.aborted) throw signal.reason;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);
  const onExternalAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onExternalAbort);

  try {
    const response = await raceAbort(
      fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "manual",
        signal: controller.signal,
      }),
      controller.signal,
    );
    if (response.status !== 200 || !matchesEndpoint(response.url, url)) {
      throw response.status === 401 || response.status === 403
        ? new MetrixError(
            "authentication",
            "Check the API token in extension preferences and Metrix.Bar’s Agent settings.",
          )
        : new MetrixError("response", "The local API could not return dashboards. Check the API URL and try again.");
    }
    const body = await raceAbort(response.text(), controller.signal);
    return parseDashboards(body);
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    if (timedOut) throw new MetrixError("timeout", "Metrix.Bar took too long to respond. Try again.");
    if (error instanceof MetrixError) throw error;
    throw new MetrixError("unavailable", "Open Metrix.Bar and check that its local API is enabled in Agent settings.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}
