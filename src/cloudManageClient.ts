import { tauriInvoke } from "./bridge";
import { serviceIdentity, type ServiceIdentity } from "./chatgptService";
import { parseCloudDetail, type CloudDetail, type CloudNetwork, type CloudRepository } from "./cloudEnvironmentService";

export type PersonalSecretNamespace = "not_sensitive" | "sensitive";

export type PersonalSecretTarget =
  | { type: "all_environment_configs" }
  | { type: "environment_config_ids"; ids: string[] };

export interface PersonalSecretEntry {
  id: string;
  name: string;
  env_var: string | null;
  target: PersonalSecretTarget | null;
}

export interface PersonalSecretsPage {
  secrets: PersonalSecretEntry[];
  next_cursor: string | null;
}

export interface CloudConfigUpdateInput {
  configId: string;
  draftId?: string | null;
  baseVersionId?: string | null;
  expectedRevision?: number | null;
  name?: string;
  description?: string;
  shareSettings?: "private" | "workspace";
  cwd?: string;
  installScript?: string;
  startSkill?: string;
  network?: CloudNetwork;
  repositories?: CloudRepository[];
}

const RESERVED_VAULT_KEYS = new Set([
  "_", "PATH", "HOME", "PWD", "OLDPWD", "SHELL", "SHLVL", "IFS", "ENV", "BASH_ENV",
  "BASHOPTS", "SHELLOPTS", "CDPATH", "FUNCNAME", "GLOBIGNORE", "HISTCMD", "NODE_OPTIONS",
  "OPTIND", "CODEX_ACCESS_TOKEN", "CODEX_HOME", "CODEX_PROXY_CERT", "CODEX_ENVIRONMENT_ID",
  "CODEX_EXEC_SERVER_REMOTE_BASE_URL", "CODEX_PRIMARY_RUNTIME", "CODEX_PRIMARY_RUNTIME_BUNDLE_VERSION",
  "CODEX_PRIMARY_RUNTIME_ROOT", "CODEX_PRIMARY_RUNTIME_NODE", "CODEX_PRIMARY_RUNTIME_NODE_MODULES",
  "CODEX_PRIMARY_RUNTIME_PYTHON", "RUST_LOG", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY",
  "NO_PROXY", "REQUESTS_CA_BUNDLE", "CURL_CA_BUNDLE", "NODE_EXTRA_CA_CERTS", "UID", "EUID",
  "PPID", "GROUPS", "DIRSTACK", "PIPESTATUS", "RANDOM", "SRANDOM", "SECONDS", "LINENO",
  "EPOCHREALTIME", "EPOCHSECONDS",
]);

const RESERVED_VAULT_PREFIXES = [
  "OAI_", "IDENTITY_", "AZURE_", "MSI_", "LD_", "DYLD_", "PYTHON", "SSL_", "GIT_CONFIG", "BASH",
];

/** Exact Official 26.1120 qLYz personal vault key validator. */
export function validatePersonalSecretKey(value: string): "missing-key" | "invalid-key" | "reserved-key" | null {
  if (value.length === 0) return "missing-key";
  if (value.length > 256 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) return "invalid-key";
  const upper = value.toUpperCase();
  return RESERVED_VAULT_KEYS.has(upper) || RESERVED_VAULT_PREFIXES.some(prefix => upper.startsWith(prefix))
    ? "reserved-key"
    : null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const sameIdentity = (a: ServiceIdentity, b: ServiceIdentity) =>
  a.accountId === b.accountId && a.userId === b.userId && a.generation === b.generation;

async function invokeCloudManage<T>(
  command: string,
  request: Record<string, unknown>,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<{ requestId: string; identity: ServiceIdentity; body: T }> {
  signal.throwIfAborted();
  const requestId = crypto.randomUUID();
  const cancel = () => { void tauriInvoke("chatgpt_service_cancel", { requestId }).catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const result = await tauriInvoke<{ requestId: string; identity: ServiceIdentity; body: T }>(command, {
      request: { requestId, expectedIdentity: identity, ...request },
    });
    signal.throwIfAborted();
    if (!result || result.requestId !== requestId || !result.identity || !sameIdentity(result.identity, identity)) {
      throw Error("服务响应与当前账号不匹配，请刷新后重试。");
    }
    const after = await serviceIdentity(signal);
    signal.throwIfAborted();
    if (!sameIdentity(after, identity)) {
      throw Error("操作期间账号发生变化，请刷新后重试。");
    }
    return result;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

function parsePersonalTarget(value: unknown): PersonalSecretTarget | null {
  if (value == null) return null;
  if (!isRecord(value)) throw Error("个人保险库目标范围格式无效。");
  if (value.type === "all_environment_configs") return { type: "all_environment_configs" };
  if (value.type === "environment_config_ids" && Array.isArray(value.ids) && value.ids.every(id => typeof id === "string" && id.length > 0)) {
    return { type: "environment_config_ids", ids: value.ids };
  }
  throw Error("个人保险库目标范围格式无效。");
}

function parsePersonalEntry(value: unknown): PersonalSecretEntry {
  if (!isRecord(value) || typeof value.id !== "string" || !value.id || typeof value.name !== "string") {
    throw Error("个人保险库条目格式无效。");
  }
  const envVar = value.env_var == null ? null : typeof value.env_var === "string" ? value.env_var : (() => { throw Error("个人保险库键名格式无效。"); })();
  return {
    id: value.id,
    name: value.name,
    env_var: envVar,
    target: parsePersonalTarget(value.target),
  };
}

function encodeNetworkPolicy(network: CloudNetwork): Record<string, unknown> {
  if (network.type !== "restricted") return { type: network.type };
  return {
    type: "restricted",
    presets: network.packageManagers ? ["package_managers"] : [],
    egress_rules: network.hosts.map(host => ({ host })),
  };
}

export async function deleteCloudEnvironmentConfig(
  configId: string,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<void> {
  await invokeCloudManage("cloud_service_delete_config", { configId }, identity, signal);
}

export async function updateCloudEnvironmentConfig(
  input: CloudConfigUpdateInput,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<CloudDetail> {
  const payload: Record<string, unknown> = {
    configId: input.configId,
    ...(input.draftId ? { draftId: input.draftId } : {}),
    ...(input.baseVersionId ? { baseVersionId: input.baseVersionId } : {}),
    ...(input.expectedRevision != null ? { expectedRevision: input.expectedRevision } : {}),
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.shareSettings !== undefined ? { shareSettings: input.shareSettings } : {}),
    ...(input.cwd !== undefined ? { cwd: input.cwd } : {}),
    ...(input.installScript !== undefined ? { installScript: input.installScript } : {}),
    ...(input.startSkill !== undefined ? { startSkill: input.startSkill } : {}),
    ...(input.network !== undefined ? { networkPolicy: encodeNetworkPolicy(input.network) } : {}),
    ...(input.repositories !== undefined ? {
      repositories: input.repositories.map(repo => ({
        repository_id: repo.id,
        ref: repo.ref,
        ...(repo.depth == null ? {} : { depth: repo.depth }),
      })),
    } : {}),
  };
  const result = await invokeCloudManage<unknown>("cloud_service_update_config", payload, identity, signal);
  return parseCloudDetail(result.body, input.configId);
}

export async function listPersonalVaultSecrets(
  namespace: PersonalSecretNamespace,
  cursor: string | null,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<PersonalSecretsPage> {
  const result = await invokeCloudManage<unknown>("cloud_service_personal_secrets", {
    operation: "list",
    namespace,
    ...(cursor ? { cursor } : {}),
  }, identity, signal);
  const body = result.body;
  if (!isRecord(body) || !Array.isArray(body.secrets) || (body.next_cursor !== null && body.next_cursor !== undefined && typeof body.next_cursor !== "string")) {
    throw Error("个人保险库列表格式无效。");
  }
  return {
    secrets: body.secrets.map(parsePersonalEntry),
    next_cursor: typeof body.next_cursor === "string" && body.next_cursor ? body.next_cursor : null,
  };
}

export async function readPersonalVaultVariableValue(
  id: string,
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<string> {
  const result = await invokeCloudManage<unknown>("cloud_service_personal_secrets", {
    operation: "read_value",
    id,
  }, identity, signal);
  if (!isRecord(result.body) || typeof result.body.value !== "string") {
    throw Error("无法读取已保存的变量值。");
  }
  return result.body.value;
}

export async function upsertPersonalVaultSecret(
  input: {
    namespace: PersonalSecretNamespace;
    id?: string;
    name: string;
    envVar: string;
    target: PersonalSecretTarget;
    value?: string;
  },
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<PersonalSecretEntry> {
  const entry = input.id
    ? {
        id: input.id,
        name: input.name,
        env_var: input.envVar,
        target: input.target,
        ...(input.value !== undefined && input.value.length > 0 ? { value: input.value } : {}),
      }
    : {
        name: input.envVar,
        env_var: input.envVar,
        target: input.target,
        value: input.value ?? "",
      };
  const result = await invokeCloudManage<unknown>("cloud_service_personal_secrets", {
    operation: "upsert",
    namespace: input.namespace,
    secrets: [entry],
  }, identity, signal);
  const body = result.body;
  if (!isRecord(body) || !Array.isArray(body.secrets) || body.secrets.length !== 1) {
    throw Error("未能确认保存结果，请刷新保险库后重试。");
  }
  const first = body.secrets[0];
  if (isRecord(first) && isRecord(first.error)) {
    throw Error(typeof first.error.code === "string" ? `保存失败（${first.error.code}），请检查键名和适用环境是否冲突。` : "保存失败，请检查条目是否冲突。");
  }
  return parsePersonalEntry(first);
}

export async function deletePersonalVaultSecrets(
  namespace: PersonalSecretNamespace,
  ids: string[],
  identity: ServiceIdentity,
  signal: AbortSignal,
): Promise<void> {
  const result = await invokeCloudManage<unknown>("cloud_service_personal_secrets", {
    operation: "delete",
    namespace,
    ids,
  }, identity, signal);
  const body = result.body;
  if (isRecord(body) && Array.isArray(body.secrets)) {
    const failed = body.secrets.find(item => isRecord(item) && isRecord(item.error));
    if (failed) throw Error("未能确认删除结果，请刷新保险库后重试。");
  }
}
