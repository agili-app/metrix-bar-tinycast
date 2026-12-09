import { Cache } from "@raycast/api";
import { useEffect, useMemo, useState } from "react";

import { fetchIconifySVGs, resolveIconifyName } from "./dashboard-icons";

export function useInlineIcons(icons: readonly (string | undefined)[]): Record<string, string> {
  const cache = useMemo(() => new Cache({ namespace: "iconify-v1" }), []);
  const [fetched, setFetched] = useState<Record<string, string>>({});

  const iconifyNames = useMemo(() => {
    const unique = new Set<string>();
    for (const icon of icons) {
      const name = resolveIconifyName(icon);
      if (name) unique.add(name);
    }
    return [...unique].sort();
  }, [icons]);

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
