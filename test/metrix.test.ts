import { once } from "node:events";
import { createServer, type IncomingMessage, type RequestListener, type Server } from "node:http";
import { text } from "node:stream/consumers";

import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  actDashboardPanel,
  type Dashboard,
  fetchAppInfo,
  fetchDashboardDetail,
  fetchDashboards,
  fetchGroups,
  fetchInboxDetail,
  fetchInboxes,
  fetchInboxMessageDetail,
  fetchInboxMessages,
  fetchRegistries,
  patchDashboard,
  refreshAllEnabledDashboards,
  refreshDashboard,
  refreshRegistry,
  setDashboardEnabled,
  updateInboxPaused,
} from "../src/lib/metrix";

const servers: Server[] = [];
const apiToken = "test-only-private-token";

function sampleDashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    id: "instance-1a2b3c4d",
    dashboard_id: "github-repo",
    name: "Work GitHub",
    title: "GitHub Repository",
    enabled: true,
    pinned: false,
    status: "ok",
    protocol_version: "0",
    ...overrides,
  };
}

async function serve(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  servers.push(server);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing test port");
  return `http://127.0.0.1:${address.port}`;
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  return JSON.parse(await text(request));
}

afterEach(async () => {
  vi.restoreAllMocks();
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.closeAllConnections();
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
});

describe("local dashboard API", () => {
  it("requests installed instances with Bearer authentication and no Origin", async () => {
    const dashboards = [
      sampleDashboard({
        id: "official--github-repo",
        name: "Work GitHub",
        status: "error",
        pinned: true,
        group: "Work",
      }),
      sampleDashboard({
        id: "off",
        dashboard_id: "calendar",
        name: "Team Calendar",
        enabled: false,
        disabled_reason: "user",
        status: "idle",
      }),
    ];
    const apiUrl = await serve((request, response) => {
      expect(request.method).toBe("GET");
      expect(request.url).toBe("/v0/dashboards");
      expect(request.headers.authorization).toBe(`Bearer ${apiToken}`);
      expect(request.headers.origin).toBeUndefined();
      response.end(JSON.stringify({ dashboards }));
    });
    expect(await fetchDashboards({ apiUrl, apiToken })).toEqual(dashboards);
  });

  it("accepts an empty installed list", async () => {
    const apiUrl = await serve((_, response) => response.end('{"dashboards":[]}'));
    expect(await fetchDashboards({ apiUrl, apiToken })).toEqual([]);
  });

  it("reads app info, dashboard detail, and sidebar groups", async () => {
    const apiUrl = await serve((request, response) => {
      if (request.url === "/v0/app") {
        response.end(
          JSON.stringify({
            platform: "darwin",
            arch: "arm64",
            build_kind: "release",
            plus: true,
            free_dashboard_limit: 5,
            protocol_version: "0",
            version: "0.4.6",
          }),
        );
        return;
      }
      if (request.url === "/v0/dashboards/gh-work") {
        response.end(
          JSON.stringify({
            id: "gh-work",
            status: "error",
            error: "Rate limit reached",
            updated_at: "2026-12-09T10:00:00Z",
            revision: 3,
            inputs: {},
            view: { panel: {}, tray: {} },
          }),
        );
        return;
      }
      if (request.url === "/v0/groups") {
        response.end(JSON.stringify({ groups: [{ name: "Work", dashboard_ids: ["gh-work"] }] }));
        return;
      }
      response.writeHead(404);
      response.end();
    });

    expect(await fetchAppInfo({ apiUrl, apiToken })).toMatchObject({ plus: true, version: "0.4.6" });
    expect(await fetchDashboardDetail({ apiUrl, apiToken }, "gh-work")).toMatchObject({
      id: "gh-work",
      error: "Rate limit reached",
    });
    expect(await fetchGroups({ apiUrl, apiToken })).toEqual([{ name: "Work", dashboard_ids: ["gh-work"] }]);
  });

  it("controls panels, refreshes dashboards, toggles enabled state, and patches metadata", async () => {
    const refreshed: string[] = [];
    const requests: Array<{ method?: string; url?: string; body: unknown }> = [];
    const apiUrl = await serve(async (request, response) => {
      if (request.method === "POST" && request.url === "/v0/dashboards/gh-work/panel") {
        requests.push({ method: request.method, url: request.url, body: await readJsonBody(request) });
        response.end(
          JSON.stringify({
            id: "gh-work",
            open: true,
            mode: "window",
            source: null,
            full_screen: false,
            always_on_top: false,
            always_on_top_supported: true,
            always_on_top_effective: false,
          }),
        );
        return;
      }
      if (request.method === "POST" && request.url?.endsWith("/refresh")) {
        refreshed.push(request.url);
        response.writeHead(202);
        response.end();
        return;
      }
      if (request.method === "GET" && request.url === "/v0/dashboards") {
        response.end(
          JSON.stringify({
            dashboards: [
              sampleDashboard({ id: "a", enabled: true }),
              sampleDashboard({ id: "b", enabled: false }),
              sampleDashboard({ id: "c", enabled: true }),
            ],
          }),
        );
        return;
      }
      if (request.method === "PUT" && request.url === "/v0/dashboards/gh-work/enabled") {
        requests.push({ method: request.method, url: request.url, body: await readJsonBody(request) });
        response.end(JSON.stringify(sampleDashboard({ id: "gh-work", enabled: false })));
        return;
      }
      if (request.method === "PATCH" && request.url === "/v0/dashboards/gh-work") {
        const body = await readJsonBody(request);
        requests.push({ method: request.method, url: request.url, body });
        response.end(JSON.stringify(sampleDashboard({ id: "gh-work", ...(body as Partial<Dashboard>) })));
        return;
      }
      response.writeHead(404);
      response.end();
    });

    const panel = await actDashboardPanel({ apiUrl, apiToken }, "gh-work", "window");
    expect(panel).toMatchObject({ open: true, mode: "window" });

    await refreshDashboard({ apiUrl, apiToken }, "gh-work");
    const batch = await refreshAllEnabledDashboards({ apiUrl, apiToken });
    expect(batch).toEqual({ refreshed: 2, failed: 0, total: 2 });
    expect(refreshed).toEqual([
      "/v0/dashboards/gh-work/refresh",
      "/v0/dashboards/a/refresh",
      "/v0/dashboards/c/refresh",
    ]);

    const disabled = await setDashboardEnabled({ apiUrl, apiToken }, "gh-work", false);
    expect(disabled.enabled).toBe(false);

    const pinned = await patchDashboard({ apiUrl, apiToken }, "gh-work", { pinned: true });
    expect(pinned.pinned).toBe(true);
    const renamed = await patchDashboard({ apiUrl, apiToken }, "gh-work", { name: "Renamed" });
    expect(renamed.name).toBe("Renamed");
    const grouped = await patchDashboard({ apiUrl, apiToken }, "gh-work", { group: "Core" });
    expect(grouped.group).toBe("Core");
    expect(requests).toEqual([
      { method: "POST", url: "/v0/dashboards/gh-work/panel", body: { action: "window" } },
      { method: "PUT", url: "/v0/dashboards/gh-work/enabled", body: { enabled: false } },
      { method: "PATCH", url: "/v0/dashboards/gh-work", body: { pinned: true } },
      { method: "PATCH", url: "/v0/dashboards/gh-work", body: { name: "Renamed" } },
      { method: "PATCH", url: "/v0/dashboards/gh-work", body: { group: "Core" } },
    ]);
  });

  it("lists and refreshes registries", async () => {
    const registry = {
      id: "official",
      name: "Official",
      url: "https://metrix.bar/dashboards/index.json",
      enabled: true,
      builtin: true,
      cached: true,
      refreshing: false,
      last_check: "2026-12-09T10:00:00Z",
      error: "",
      entry_count: 1,
      entries: [
        {
          id: "github-repo",
          name: "GitHub Repository",
          status: "available",
          version: "1.2.0",
          installed: [],
        },
      ],
    };
    const apiUrl = await serve((request, response) => {
      if (request.method === "GET" && request.url === "/v0/registries?include_entries=true") {
        response.end(JSON.stringify({ registries: [registry] }));
        return;
      }
      if (request.method === "POST" && request.url === "/v0/registries/official/refresh") {
        response.end(JSON.stringify(registry));
        return;
      }
      response.writeHead(404);
      response.end();
    });

    expect(await fetchRegistries({ apiUrl, apiToken }, true)).toEqual([registry]);
    expect(await refreshRegistry({ apiUrl, apiToken }, "official")).toEqual(registry);
  });

  it("reads Plus inboxes, details, pause toggles, and parsed messages", async () => {
    const summary = {
      id: "build-alerts",
      name: "Build Alerts",
      address: "build-alerts@agili-inbox.com",
      paused: false,
      auth: { mode: "url" },
      message_count: 1,
      last_received_at: 1796800000000,
      secret_fingerprint: "sha256:abc",
      secret_available: true,
      webhook_url: null,
      used_by: ["gh-work"],
    };
    const detail = {
      ...summary,
      secret: "demo-secret",
      webhook_url: "https://inbox.example/hook/demo-secret",
    };
    const message = {
      seq: 7,
      inbox_id: "build-alerts",
      source: "email",
      received_at: 1796800000000,
      size: 256,
      subject: "Deploy succeeded",
      sender: "ci@example.com",
    };
    const parsed = {
      ...message,
      parsed: {
        subject: "Deploy succeeded",
        from: [{ name: "CI", address: "ci@example.com" }],
        to: [{ address: "build-alerts@agili-inbox.com" }],
        cc: [],
        text: "Release v0.4.6 is live.",
        attachments: [],
      },
    };

    const patchBodies: unknown[] = [];
    const apiUrl = await serve(async (request, response) => {
      if (request.method === "GET" && request.url === "/v0/inboxes") {
        response.end(JSON.stringify({ inboxes: [summary] }));
        return;
      }
      if (request.method === "GET" && request.url === "/v0/inboxes/build-alerts") {
        response.end(JSON.stringify(detail));
        return;
      }
      if (request.method === "PATCH" && request.url === "/v0/inboxes/build-alerts") {
        patchBodies.push(await readJsonBody(request));
        response.end(JSON.stringify({ ...detail, paused: true }));
        return;
      }
      if (request.method === "GET" && request.url === "/v0/inboxes/build-alerts/messages?limit=50") {
        response.end(JSON.stringify({ messages: [message] }));
        return;
      }
      if (request.method === "GET" && request.url === "/v0/inboxes/build-alerts/messages/7?format=parsed") {
        response.end(JSON.stringify(parsed));
        return;
      }
      response.writeHead(404);
      response.end();
    });

    expect(await fetchInboxes({ apiUrl, apiToken })).toEqual([summary]);
    expect(await fetchInboxDetail({ apiUrl, apiToken }, "build-alerts")).toEqual(detail);
    expect((await updateInboxPaused({ apiUrl, apiToken }, "build-alerts", true)).paused).toBe(true);
    expect(patchBodies).toEqual([{ paused: true }]);
    expect(await fetchInboxMessages({ apiUrl, apiToken }, "build-alerts")).toEqual([message]);
    expect(await fetchInboxMessageDetail({ apiUrl, apiToken }, "build-alerts", 7)).toEqual(parsed);
  });

  it("maps RFC 9457 error codes safely without exposing raw detail content", async () => {
    const cases = [
      { status: 401, body: JSON.stringify({ code: "unauthorized", detail: apiToken }), kind: "authentication" },
      { status: 403, body: JSON.stringify({ code: "subscription_required", detail: apiToken }), kind: "subscription" },
      { status: 403, body: JSON.stringify({ code: "account_session_expired", detail: apiToken }), kind: "account" },
      { status: 409, body: JSON.stringify({ code: "panel_unavailable", detail: apiToken }), kind: "conflict" },
      { status: 410, body: JSON.stringify({ code: "account_closed", detail: apiToken }), kind: "account" },
      { status: 429, body: JSON.stringify({ code: "rate_limited", detail: apiToken }), kind: "rate_limit" },
      { status: 503, body: JSON.stringify({ code: "inbox_unavailable", detail: apiToken }), kind: "unavailable" },
    ] as const;

    for (const testCase of cases) {
      const apiUrl = await serve((_, response) => {
        response.writeHead(testCase.status, { "Content-Type": "application/problem+json" });
        response.end(testCase.body);
      });
      await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: testCase.kind });
      await expect(fetchDashboards({ apiUrl, apiToken })).rejects.not.toThrow(apiToken);
    }
  });

  it("does not follow redirects or forward the token to another endpoint", async () => {
    let forwarded = false;
    const destination = await serve((_, response) => {
      forwarded = true;
      response.end('{"dashboards":[]}');
    });
    const apiUrl = await serve((_, response) => {
      response.writeHead(302, { Location: destination });
      response.end();
    });
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: "response" });
    expect(forwarded).toBe(false);
  });

  it("rejects responses whose final URL diverges from the local endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      status: 200,
      url: "https://example.com/v0/dashboards",
      text: () => Promise.resolve('{"dashboards":[]}'),
    } as Response);
    await expect(fetchDashboards({ apiUrl: "http://127.0.0.1:6387", apiToken })).rejects.toMatchObject({
      kind: "response",
    });
  });

  it.each([
    "not a URL",
    "https://127.0.0.1:6387",
    "http://example.com",
    "http://127.0.0.1.example.com",
    "http://192.168.1.1:6387",
    "http://user:password@127.0.0.1:6387",
    "http://127.0.0.1:6387/v0",
    "http://127.0.0.1:6387/?token=secret",
    "http://127.0.0.1:6387/#secret",
  ])("rejects an invalid or non-loopback API base URL %s before sending credentials", async (apiUrl) => {
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: "configuration" });
  });

  it.each(["", " ", "token\r\nInjected: header"])("rejects an unusable token %j", async (token) => {
    await expect(fetchDashboards({ apiUrl: "http://127.0.0.1:6387", apiToken: token })).rejects.toMatchObject({
      kind: "configuration",
    });
  });

  it.each([
    "not JSON with test-only-private-token",
    "{}",
    '{"dashboards":null}',
    '{"dashboards":[{"id":"a","title":"A","enabled":true}]}',
    JSON.stringify({ dashboards: [{ ...sampleDashboard(), icon: 42 }] }),
    JSON.stringify({ dashboards: [{ ...sampleDashboard(), id: "a/b" }] }),
    JSON.stringify({ dashboards: [{ ...sampleDashboard(), id: "\ud800" }] }),
  ])("rejects malformed responses without displaying raw content", async (body) => {
    const apiUrl = await serve((_, response) => response.end(body));
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: "response" });
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.not.toThrow(apiToken);
  });

  it("explains that the app or local API is unavailable", async () => {
    const server = createServer();
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test port");
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await expect(fetchDashboards({ apiUrl: `http://127.0.0.1:${address.port}`, apiToken })).rejects.toMatchObject({
      kind: "unavailable",
    });
  });

  it("cancels a request when the command is closed or refreshed", async () => {
    const controller = new AbortController();
    const reason = new Error("Command closed");
    const apiUrl = await serve(() => controller.abort(reason));
    await expect(fetchDashboards({ apiUrl, apiToken }, controller.signal)).rejects.toBe(reason);
  });

  it("cancels immediately even when the host fetch bridge ignores in-flight signals", async () => {
    const controller = new AbortController();
    const reason = new Error("Command closed in Tinycast");
    vi.spyOn(globalThis, "fetch").mockReturnValue(new Promise<Response>(() => undefined));
    queueMicrotask(() => controller.abort(reason));
    await expect(fetchDashboards({ apiUrl: "http://127.0.0.1:6387", apiToken }, controller.signal)).rejects.toBe(
      reason,
    );
  });

  it("cancels while a successful response body is still streaming", async () => {
    const controller = new AbortController();
    const reason = new Error("Command closed during response");
    const apiUrl = await serve((_, response) => {
      response.writeHead(200, { "Content-Length": "1000" });
      response.write('{"dashboards":');
      setImmediate(() => controller.abort(reason));
    });
    await expect(fetchDashboards({ apiUrl, apiToken }, controller.signal)).rejects.toBe(reason);
  });

  it("reports a disconnected successful response without exposing its body", async () => {
    const apiUrl = await serve((_, response) => {
      response.writeHead(200, { "Content-Length": "1000" });
      response.write(apiToken);
      setImmediate(() => response.destroy());
    });
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("times out a server that never responds", async () => {
    const apiUrl = await serve(() => undefined);
    await expect(fetchDashboards({ apiUrl, apiToken })).rejects.toMatchObject({ kind: "timeout" });
  }, 10_000);
});
