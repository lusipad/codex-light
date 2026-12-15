import { callAppServer } from "./bridge";
import type { ModelInfo } from "./types";

export async function loadModelCatalog(modelProvider?: string | null): Promise<ModelInfo[]> {
  const trimmedProvider = typeof modelProvider === "string" && modelProvider.trim() ? modelProvider.trim() : null;
  const models = new Map<string, ModelInfo>();
  const cursors = new Set<string>();
  let cursor: string | null = null;
  let useProviderParam = Boolean(trimmedProvider);
  do {
    let page: { data: ModelInfo[]; nextCursor?: string | null };
    try {
      page = await callAppServer("model/list", {
        cursor,
        includeHidden: true,
        limit: 100,
        ...(useProviderParam && trimmedProvider ? { modelProvider: trimmedProvider } : {}),
      });
    } catch (error) {
      const msg = String(error || "").toLowerCase();
      if (useProviderParam && (msg.includes("unknown field") || msg.includes("invalid params") || msg.includes("modelprovider"))) {
        useProviderParam = false;
        page = await callAppServer("model/list", {
          cursor,
          includeHidden: true,
          limit: 100,
        });
      } else {
        throw error;
      }
    }
    if (!Array.isArray(page?.data)) throw Error("模型目录返回格式无效");
    for (const model of page.data) {
      if (!model || typeof model.id !== "string" || !model.id.trim()
        || model.model !== undefined && (typeof model.model !== "string" || !model.model.trim())) {
        throw Error("模型目录条目格式无效");
      }
      models.set(model.id, model);
    }
    cursor = page.nextCursor ?? null;
    if (cursor !== null && (typeof cursor !== "string" || !cursor)) throw Error("模型目录分页格式无效");
    if (cursor !== null) {
      if (cursors.has(cursor)) throw Error("模型目录分页重复，请重新读取");
      cursors.add(cursor);
    }
  } while (cursor !== null);
  return [...models.values()];
}
