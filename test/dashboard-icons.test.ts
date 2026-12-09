import { Buffer } from "node:buffer";

import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { dashboardIconSource, fetchIconifySVGs, resolveIconifyName } from "../src/lib/dashboard-icons";

const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>';

afterEach(() => {
  vi.restoreAllMocks();
});

describe("dashboard icons", () => {
  it.each([
    `data:image/svg+xml,${encodeURIComponent(svg)}`,
    `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
  ])("adapts embedded monochrome SVGs to both themes", (icon) => {
    const source = dashboardIconSource(icon) as { light: string; dark: string };
    expect(decodeURIComponent(source.light)).toContain('fill="#222326"');
    expect(decodeURIComponent(source.dark)).toContain('fill="#ffffff"');
  });

  it("pads viewBox and normalizes pixel dimensions on inline SVGs to match Tinycast row icons", () => {
    const emSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="1em" height="1em" viewBox="0 0 24 24"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>';
    const source = dashboardIconSource(`data:image/svg+xml,${encodeURIComponent(emSvg)}`) as {
      light: string;
      dark: string;
    };
    const decodedLight = decodeURIComponent(source.light);
    expect(decodedLight).toContain('width="64" height="64"');
    expect(decodedLight).toContain('viewBox="-5.143 -5.143 34.286 34.286"');
    expect(decodedLight).not.toContain('width="1em"');
    expect(decodedLight).toContain('fill="#222326"');

    const sizedSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><path fill="#ff6600" d="M0 0h24v24H0z"/></svg>';
    const sized = dashboardIconSource(`data:image/svg+xml,${encodeURIComponent(sizedSvg)}`) as string;
    expect(decodeURIComponent(sized)).toContain('width="64" height="64" viewBox="-5.143 -5.143 34.286 34.286"');
  });

  it("preserves brand colors and image URLs", () => {
    const brand = `data:image/svg+xml,${encodeURIComponent(svg.replace("currentColor", "#ff6600"))}`;
    expect(dashboardIconSource(brand)).toBe(brand);
    expect(dashboardIconSource("https://example.com/brand.png")).toBe("https://example.com/brand.png");
    expect(dashboardIconSource("data:image/png;base64,aW1hZ2U=")).toBe("data:image/png;base64,aW1hZ2U=");
  });

  it.each([
    ["dashboard-3-line", "ri:dashboard-3-line", "ri/dashboard-3-line"],
    ["cloud.sun", "ri:sun-cloudy-line", "ri/sun-cloudy-line"],
    ["mdi:github", "mdi:github", "mdi/github"],
    ["iconify:simple-icons:openai", "simple-icons:openai", "simple-icons/openai"],
  ])("resolves the dashboard's named icon %s", (icon, normalized, path) => {
    expect(resolveIconifyName(icon)).toBe(normalized);
    expect(dashboardIconSource(icon)).toEqual({
      light: `https://api.iconify.design/${path}.svg?color=%23222326`,
      dark: `https://api.iconify.design/${path}.svg?color=%23ffffff`,
    });
  });

  it("prefers cached inline SVGs over remote Iconify URLs to avoid Tinycast downscaling", () => {
    const cachedSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>';
    const source = dashboardIconSource("dashboard-3-line", { "ri:dashboard-3-line": cachedSvg }) as {
      light: string;
      dark: string;
    };
    expect(source.light).toMatch(/^data:image\/svg\+xml,/u);
    expect(decodeURIComponent(source.light)).toContain('fill="#222326"');
    expect(decodeURIComponent(source.dark)).toContain('fill="#ffffff"');
  });

  it("batches Iconify JSON requests by prefix, resolves aliases, and ignores unsafe or failed responses", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((input) => {
      const url = String(input);
      if (url.startsWith("https://api.iconify.design/ri.json?")) {
        return Promise.resolve({
          status: 200,
          json: () =>
            Promise.resolve({
              width: 24,
              height: 24,
              icons: {
                "dashboard-3-line": { body: '<path fill="currentColor" d="M1 1"/>' },
                unsafe: { body: "<script>alert(1)</script>" },
              },
              aliases: {
                "alias-icon": { parent: "dashboard-3-line", width: 20 },
              },
            }),
        } as Response);
      }
      return Promise.resolve({ status: 503 } as Response);
    });

    const loaded = await fetchIconifySVGs(["ri:dashboard-3-line", "ri:alias-icon", "ri:unsafe", "mdi:missing"]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(loaded["ri:dashboard-3-line"]).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24"><path fill="currentColor" d="M1 1"/></svg>',
    );
    expect(loaded["ri:alias-icon"]).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 20 24"><path fill="currentColor" d="M1 1"/></svg>',
    );
    expect(loaded["ri:unsafe"]).toBeUndefined();
    expect(loaded["mdi:missing"]).toBeUndefined();
  });

  it.each([
    undefined,
    "",
    " ",
    "unknown",
    "../icon.svg",
    "data:image/svg+xml",
    "data:image/svg+xml,%zz",
    "data:image/svg+xml;base64,bm90LXN2Zw==",
  ])("falls back for missing or unsupported icons without blocking the list", (icon) =>
    expect(dashboardIconSource(icon)).toBeUndefined(),
  );
});
