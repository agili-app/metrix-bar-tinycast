import { mapStatusError, MetrixError } from "./errors";
import type { ConnectionPreferences } from "./schemas";

export const LOCAL_TIMEOUT_MS = 5_000;
export const NETWORK_TIMEOUT_MS = 15_000;
export const REGISTRY_REFRESH_TIMEOUT_MS = 30_000;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  query?: Record<string, string | number | boolean>;
  body?: unknown;
  expectedStatuses?: readonly number[];
  timeoutMs?: number;
  signal?: AbortSignal;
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

export async function sendRequest(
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
