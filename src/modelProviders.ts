import { callAppServer } from "./bridge";
import { configBatchWrite, configRead, configRequirementsRead } from "./config";
import type { ModelInfo } from "./types";

export interface ModelProviderSummaryItem {
  id: string;
  name: string;
  baseUrl: string | null;
  isBuiltin: boolean;
  canEdit: boolean;
  /** Session-only temporary provider created in memory; never written to config.toml. */
  isEphemeral?: boolean;
  wireApi?: string;
  envKey?: string;
  settingsType?: string;
}

export type TemporaryProviderAuthMode = "apiKey" | "envKey" | "none";

export interface TemporaryCustomModelProvider {
  id: string;
  name: string;
  baseUrl: string;
  models: string[];
  authMode: TemporaryProviderAuthMode;
  /** Pure in-memory secret passed via experimental_bearer_token on thread/start; never persisted. */
  apiKey?: string;
  envKey?: string;
  wireApi: "responses";
}

export interface TemporaryProviderDraftInput {
  id?: string;
  name: string;
  baseUrl: string;
  modelsText: string;
  authMode: TemporaryProviderAuthMode;
  apiKey?: string;
  envKey?: string;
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

const ENV_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function parseTemporaryModelList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const trimmed = part.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

function makeTemporaryProviderId(name: string, takenIds: Set<string>): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  const base = slug ? `temp_${slug}` : "temp_provider";
  if (!takenIds.has(base)) return base;
  let index = 2;
  while (takenIds.has(`${base}_${index}`)) index += 1;
  return `${base}_${index}`;
}

export function validateTemporaryCustomProvider(
  input: TemporaryProviderDraftInput,
  existingIds: Iterable<string> = []
): { ok: true; value: TemporaryCustomModelProvider } | { ok: false; error: string } {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "请输入临时提供商名称" };

  const baseUrl = input.baseUrl.trim();
  if (!baseUrl) return { ok: false, error: "请输入 Base URL（例如 https://api.example.com/v1）" };
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(baseUrl);
  } catch {
    return { ok: false, error: "Base URL 格式无效，请填写完整的 http:// 或 https:// 地址" };
  }
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    return { ok: false, error: "Base URL 仅支持 http:// 或 https:// 协议" };
  }

  const models = parseTemporaryModelList(input.modelsText);
  if (models.length === 0) {
    return { ok: false, error: "请至少填写一个模型 ID（多个模型可用逗号分隔）" };
  }

  const authMode: TemporaryProviderAuthMode =
    input.authMode === "envKey" || input.authMode === "none" ? input.authMode : "apiKey";
  const apiKey = (input.apiKey || "").trim();
  const envKey = (input.envKey || "").trim();

  if (authMode === "apiKey" && !apiKey) {
    return { ok: false, error: "请输入临时 API Key，或切换为环境变量 / 无需密钥" };
  }
  if (authMode === "envKey") {
    if (!envKey) return { ok: false, error: "请输入环境变量名（例如 DEEPSEEK_API_KEY）" };
    if (!ENV_KEY_RE.test(envKey)) {
      return { ok: false, error: "环境变量名仅支持字母、数字与下划线，且不能以数字开头" };
    }
  }

  const taken = new Set<string>(["openai"]);
  for (const id of existingIds) {
    if (id) taken.add(id);
  }
  const existingEditId = input.id?.trim();
  const id = existingEditId || makeTemporaryProviderId(name, taken);

  return {
    ok: true,
    value: {
      id,
      name,
      baseUrl: baseUrl.replace(/\/+$/, ""),
      models,
      authMode,
      ...(authMode === "apiKey" ? { apiKey } : {}),
      ...(authMode === "envKey" ? { envKey } : {}),
      wireApi: "responses",
    },
  };
}

export function toTemporaryProviderSummary(provider: TemporaryCustomModelProvider): ModelProviderSummaryItem {
  return {
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    isBuiltin: false,
    canEdit: true,
    isEphemeral: true,
    wireApi: provider.wireApi,
    envKey: provider.envKey,
    settingsType: "temporaryCustom",
  };
}

export function buildTemporaryProviderModels(provider: TemporaryCustomModelProvider): ModelInfo[] {
  return provider.models.map((modelId, index) => ({
    id: modelId,
    model: modelId,
    displayName: modelId,
    description: `${provider.name}（临时提供商）`,
    hidden: false,
    isDefault: index === 0,
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: [
      { reasoningEffort: "low", description: "快速响应" },
      { reasoningEffort: "medium", description: "平衡" },
      { reasoningEffort: "high", description: "深度推理" },
    ],
  }));
}

/**
 * Builds the `thread/start.config` inline override for an in-memory temporary provider.
 * Verified against codex app-server: passes `model_providers.<id>` per thread without touching `config.toml`.
 */
export function buildTemporaryProviderThreadConfig(
  provider: TemporaryCustomModelProvider
): Record<string, unknown> {
  const providerConfig: Record<string, unknown> = {
    name: provider.name,
    base_url: provider.baseUrl,
    wire_api: provider.wireApi || "responses",
  };
  if (provider.authMode === "apiKey" && provider.apiKey) {
    providerConfig.experimental_bearer_token = provider.apiKey;
  } else if (provider.authMode === "envKey" && provider.envKey) {
    providerConfig.env_key = provider.envKey;
  }
  return {
    model_providers: {
      [provider.id]: providerConfig,
    },
  };
}
