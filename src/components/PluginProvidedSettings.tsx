import React, { useEffect, useRef, useState } from "react";
import { callAppServer } from "../bridge";
import type { PluginDetail } from "../plugins";
import { discoverPluginProvidedSettings, type PluginProvidedSettingsView } from "../pluginProvidedSettings";
import { PluginProvidedSettingsForm } from "./PluginProvidedSettingsForm";

export async function readPluginProvidedSettingsViews(detail: PluginDetail): Promise<PluginProvidedSettingsView[]> {
  const rows: unknown[] = [], cursors = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: { data: unknown[]; nextCursor?: string | null } = await callAppServer("mcpServerStatus/list", { cursor, limit: 100, detail: "full" });
    if (!Array.isArray(page?.data)) throw Error("MCP 状态响应格式无效");
    rows.push(...page.data); cursor = page.nextCursor ?? null;
    if (cursor !== null) {
      if (typeof cursor !== "string" || !cursor.trim() || cursors.has(cursor)) throw Error("MCP 状态分页无效");
      cursors.add(cursor);
    }
  } while (cursor !== null);
  return discoverPluginProvidedSettings(detail, rows, "local");
}

export function PluginProvidedSettings({ detail, identity }: { detail: PluginDetail; identity: string }) {
  const installed = detail.summary.installed;
  const mcpServersKey = JSON.stringify(detail.mcpServers ?? []);
  const scope = JSON.stringify([identity, detail.marketplacePath, detail.marketplaceName, detail.summary.id]);
  const discoveryKey = JSON.stringify([scope, installed, mcpServersKey]);
  const current = useRef(discoveryKey); current.current = discoveryKey;
  const latestDetail = useRef(detail); latestDetail.current = detail;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ key: string; views: PluginProvidedSettingsView[]; error: boolean } | null>(null);
  useEffect(() => {
    if (!installed) return;
    let alive = true;
    setState(null);
    void readPluginProvidedSettingsViews(latestDetail.current).then(views => {
      if (alive && current.current === discoveryKey) setState({ key: discoveryKey, views, error: false });
    }).catch(() => {
      if (alive && current.current === discoveryKey) setState({ key: discoveryKey, views: [], error: true });
    });
    return () => { alive = false; };
  }, [discoveryKey, installed, revision]);
  const visible = state?.key === discoveryKey ? state : null;
  if (!installed || !visible || !visible.error && !visible.views.length) return null;
  return <section aria-label="设置"><h2>设置</h2>
    {visible.error ? <div role="alert"><p>无法加载或保存设置。请重试。</p><button type="button" className="secondary-btn-sm" onClick={() => setRevision(value => value + 1)}>重试</button></div>
      : visible.views.map(view => <div key={JSON.stringify([view.hostId, view.server, view.readTool])}>
        {visible.views.length > 1 && <h3>{view.title}</h3>}
        <PluginProvidedSettingsForm view={view} identity={identity} disabled={detail.summary.availability === "DISABLED_BY_ADMIN"} />
      </div>)}
  </section>;
}
