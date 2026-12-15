import { callAppServer } from "./bridge";
import { configBatchWrite, configRead, configRequirementsRead } from "./config";

export interface ModelProviderSummaryItem {
  id: string;
  name: string;
  baseUrl: string | null;
  isBuiltin: boolean;
  canEdit: boolean;
  wireApi?: string;
  envKey?: string;
  settingsType?: string;
}

export interface ModelProviderCatalogSnapshot {
  providers: ModelProviderSummaryItem[];
  defaultProviderId: string;
  managedProviderId: string | null;
  canChangeDefault: boolean;
  source: "rpc" | "config";
}

function readManagedModelProvider(requirements: unknown): string | null {
  if (!requirements || typeof requirements !== "object") return null;
  const rec = requirements as Record<string, unknown>;
  const val = rec.modelProvider ?? rec.model_provider;
  return typeof val === "string" && val.trim() ? val.trim() : null;
}

function parseProvidersFromConfig(config: Record<string, unknown>): ModelProviderSummaryItem[] {
  const byId = new Map<string, ModelProviderSummaryItem>();
  byId.set("openai", {
    id: "openai",
    name: "OpenAI",
    baseUrl: null,
    isBuiltin: true,
    canEdit: false,
    settingsType: "openai",
  });
  const rawMap = config.model_providers;
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const [id, rawVal] of Object.entries(rawMap as Record<string, unknown>)) {
      const trimmedId = id.trim();
      if (!trimmedId || !rawVal || typeof rawVal !== "object" || Array.isArray(rawVal)) continue;
      const rec = rawVal as Record<string, unknown>;
      byId.set(trimmedId, {
        id: trimmedId,
        name:
          typeof rec.name === "string" && rec.name.trim()
            ? rec.name.trim()
            : trimmedId === "openai"
              ? "OpenAI"
              : trimmedId,
        baseUrl: typeof rec.base_url === "string" && rec.base_url.trim() ? rec.base_url.trim() : null,
        isBuiltin: trimmedId === "openai",
        canEdit: trimmedId !== "openai",
        wireApi: typeof rec.wire_api === "string" && rec.wire_api.trim() ? rec.wire_api.trim() : undefined,
        envKey: typeof rec.env_key === "string" && rec.env_key.trim() ? rec.env_key.trim() : undefined,
        settingsType: trimmedId === "openai" ? "openai" : "customGateway",
      });
    }
  }
  return sortProviders([...byId.values()]);
}

function sortProviders(list: ModelProviderSummaryItem[]): ModelProviderSummaryItem[] {
  return [...list].sort((a, b) => {
    if (a.id === "openai") return -1;
    if (b.id === "openai") return 1;
    return a.name.localeCompare(b.name);
  });
}

function isUnsupportedRpcError(error: unknown): boolean {
  const msg = String(error || "").toLowerCase();
  return (
    msg.includes("method not found") ||
    msg.includes("unknown method") ||
    msg.includes("not supported") ||
    msg.includes("unimplemented") ||
    msg.includes("-32601")
  );
}

/**
 * Loads available model providers from app-server (`modelProvider/list` in 0.177+)
 * and merges with `config/read` so older app-server versions (0.165) work identically.
 * Read-only: never mutates `config.toml`.
 */
export async function loadModelProviders(cwd?: string): Promise<ModelProviderCatalogSnapshot> {
  const [rpcRes, cfgRes, reqRes] = await Promise.all([
    callAppServer<{
      data?: Array<{
        id?: string;
        name?: string;
        baseUrl?: string | null;
        canEdit?: boolean;
        settings?: { type?: string };
      }>;
      defaultProviderId?: string;
      canChangeDefault?: boolean;
    }>("modelProvider/list", {}).catch(() => null),
    configRead(cwd, false).catch(() => ({ config: {} as Record<string, unknown> })),
    configRequirementsRead().catch(() => ({ requirements: null })),
  ]);

  const managedProviderId = readManagedModelProvider(reqRes?.requirements);
  const configProviders = parseProvidersFromConfig(cfgRes?.config ?? {});
  const byId = new Map<string, ModelProviderSummaryItem>();
  for (const item of configProviders) {
    byId.set(item.id, item);
  }

  let source: "rpc" | "config" = "config";
  if (rpcRes && Array.isArray(rpcRes.data)) {
    source = "rpc";
    for (const raw of rpcRes.data) {
      const id = typeof raw?.id === "string" ? raw.id.trim() : "";
      if (!id) continue;
      const existing = byId.get(id);
      byId.set(id, {
        id,
        name:
          typeof raw.name === "string" && raw.name.trim()
            ? raw.name.trim()
            : existing?.name || (id === "openai" ? "OpenAI" : id),
        baseUrl:
          typeof raw.baseUrl === "string" && raw.baseUrl.trim()
            ? raw.baseUrl.trim()
            : existing?.baseUrl ?? null,
        isBuiltin: id === "openai" || raw.settings?.type === "openai",
        canEdit: typeof raw.canEdit === "boolean" ? raw.canEdit : id !== "openai",
        wireApi: existing?.wireApi,
        envKey: existing?.envKey,
        settingsType: raw.settings?.type ?? existing?.settingsType,
      });
    }
  }

  const configuredDefault =
    (typeof rpcRes?.defaultProviderId === "string" && rpcRes.defaultProviderId.trim()) ||
    (typeof cfgRes?.config?.model_provider === "string" && cfgRes.config.model_provider.trim()) ||
    "openai";

  const defaultProviderId = managedProviderId ?? configuredDefault;
  const canChangeDefault =
    managedProviderId === null && (rpcRes?.canChangeDefault !== undefined ? Boolean(rpcRes.canChangeDefault) : true);

  if (!byId.has(defaultProviderId)) {
    byId.set(defaultProviderId, {
      id: defaultProviderId,
      name: defaultProviderId === "openai" ? "OpenAI" : defaultProviderId,
      baseUrl: null,
      isBuiltin: defaultProviderId === "openai",
      canEdit: defaultProviderId !== "openai",
    });
  }

  return {
    providers: sortProviders([...byId.values()]),
    defaultProviderId,
    managedProviderId,
    canChangeDefault,
    source,
  };
}

/**
 * Permanently updates the default model provider in `config.toml` (opt-in only).
 * Temporary switching MUST NOT call this function.
 */
export async function setDefaultModelProvider(providerId: string): Promise<void> {
  const trimmed = providerId.trim();
  if (!trimmed) throw new Error("提供商 ID 不能为空");
  try {
    await callAppServer("modelProvider/default/set", { providerId: trimmed });
    return;
  } catch (error) {
    if (!isUnsupportedRpcError(error)) {
      // Fall through to config/batchWrite only when the RPC method is unsupported.
      throw error;
    }
  }
  await configBatchWrite(
    [{ keyPath: "model_provider", value: trimmed, mergeStrategy: "replace" }],
    { reloadUserConfig: true }
  );
}

export function resolveEffectiveModelProvider(input: {
  temporaryProviderId?: string | null;
  defaultProviderId?: string | null;
  managedProviderId?: string | null;
}): {
  effectiveProviderId: string;
  defaultProviderId: string;
  isTemporary: boolean;
  canSwitch: boolean;
} {
  const defaultProviderId = (input.defaultProviderId || "openai").trim() || "openai";
  const managed = input.managedProviderId?.trim() || null;
  if (managed) {
    return {
      effectiveProviderId: managed,
      defaultProviderId: managed,
      isTemporary: false,
      canSwitch: false,
    };
  }
  const temporary = input.temporaryProviderId?.trim() || null;
  const isTemporary = Boolean(temporary && temporary !== defaultProviderId);
  return {
    effectiveProviderId: temporary || defaultProviderId,
    defaultProviderId,
    isTemporary,
    canSwitch: true,
  };
}
