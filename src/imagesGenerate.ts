import type { ImagesAccess } from "./imagesClient";
import { CHATGPT_CLIENT_ROOT, createChatgptTextRequest, createChatgptUserMessage } from "./chatgptMessages";
import { applyChatgptStreamFrame, closeChatgptStream, createChatgptStreamState, type ChatgptStreamState } from "./chatgptStreamState";
import { stopChatgptText, submitChatgptText } from "./chatgptTextClient";
import { readWorkModelCatalog, selectWorkHomeModel } from "./workModelCatalog";

export type ImageGenerationPhase = "preparing" | "accepted" | "generating" | "finalizing";

export interface ImageGenerationProgress {
  phase: ImageGenerationPhase;
  label: string;
  imageTitle: string | null;
}

export interface ImageGenerationResult {
  conversationId: string | null;
  generatedImageCount: number;
  imageTitle: string | null;
  assistantText: string | null;
}

export interface GenerateImageInput {
  access: ImagesAccess;
  prompt: string;
  signal: AbortSignal;
  onAccepted?: () => void;
  onConversationId?: (conversationId: string) => void;
  onProgress?: (progress: ImageGenerationProgress) => void;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const trimText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

function isImageToolName(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const lower = value.toLowerCase();
  return lower.includes("image_gen") || lower.includes("dalle") || lower.includes("t2uay3k") || lower.includes("picture");
}

function errorText(error: unknown): string {
  if (isRecord(error)) {
    if (typeof error.message === "string" && error.message.trim()) return error.message.trim();
    if (typeof error.error === "string" && error.error.trim()) return error.error.trim();
    if (isRecord(error.error) && typeof error.error.message === "string" && error.error.message.trim()) {
      return error.error.message.trim();
    }
    if (typeof error.detail === "string" && error.detail.trim()) return error.detail.trim();
  }
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  if (typeof error === "string" && error.trim()) return error.trim();
  return "图像生成请求未完成。";
}

function isFatalCatalogError(error: unknown): boolean {
  if (!isRecord(error) || typeof error.code !== "string") return false;
  return ["not_logged_in", "unauthorized", "invalid_auth", "auth_expired", "account_changed", "cancelled"].includes(error.code);
}

async function resolveImageModelSlug(access: ImagesAccess, signal: AbortSignal): Promise<string> {
  try {
    const catalog = await readWorkModelCatalog(access.identity, signal);
    signal.throwIfAborted();
    const chosen = selectWorkHomeModel(catalog, { homeSelection: null, lastSelection: null, plan: null });
    if (!chosen.isWorkModel && chosen.selection.slug) return chosen.selection.slug;
    if (catalog.defaultModelSlug && catalog.modelConfigBySlug[catalog.defaultModelSlug]?.isWorkModeModel !== true) {
      return catalog.defaultModelSlug;
    }
    const nonWork = catalog.options.find(
      option => option.slug && option.isAvailable !== false && catalog.modelConfigBySlug[option.slug]?.isWorkModeModel !== true,
    );
    return nonWork?.slug || "auto";
  } catch (error) {
    if (signal.aborted || isFatalCatalogError(error)) throw error;
    return "auto";
  }
}

interface StreamInspection {
  hasImageToolActivity: boolean;
  generatedImageCount: number;
  imageTitle: string | null;
  assistantText: string | null;
}

export function inspectImageGenerationStream(stream: ChatgptStreamState): StreamInspection {
  let hasImageToolActivity = false;
  let imageTitle: string | null = null;
  let assistantText: string | null = null;
  const assetPointers = new Set<string>();

  for (const id of stream.messageIds) {
    const entry = stream.messages[id];
    if (!entry) continue;
    const raw = entry.raw;
    const author = isRecord(raw.author) ? raw.author : null;
    const role = typeof author?.role === "string" ? author.role : "";
    const authorName = typeof author?.name === "string" ? author.name : "";
    const recipient = typeof raw.recipient === "string" ? raw.recipient : null;
    const metadata = isRecord(raw.metadata) ? raw.metadata : null;
    const content = isRecord(raw.content) ? raw.content : null;
    const contentType = typeof content?.content_type === "string" ? content.content_type : "";

    if (isImageToolName(recipient) || (role === "tool" && isImageToolName(authorName))) {
      hasImageToolActivity = true;
    }
    const metaTitle = trimText(metadata?.image_gen_title);
    if (metaTitle) {
      hasImageToolActivity = true;
      imageTitle = metaTitle;
    }
    if (metadata && ("dalle" in metadata || "image_gen_async" in metadata || "generation_id" in metadata)) {
      hasImageToolActivity = true;
    }

    if (contentType === "image_asset_pointer") {
      hasImageToolActivity = true;
      const pointer = trimText(content?.asset_pointer) ?? `asset:${id}`;
      assetPointers.add(pointer);
    } else if (contentType === "multimodal_text" && Array.isArray(content?.parts)) {
      const textChunks: string[] = [];
      for (let index = 0; index < content.parts.length; index++) {
        const part = content.parts[index];
        if (typeof part === "string") {
          if (part.trim()) textChunks.push(part.trim());
        } else if (isRecord(part)) {
          if (part.content_type === "image_asset_pointer" || typeof part.asset_pointer === "string") {
            hasImageToolActivity = true;
            assetPointers.add(trimText(part.asset_pointer) ?? `asset:${id}:${index}`);
          } else if (typeof part.text === "string" && part.text.trim()) {
            textChunks.push(part.text.trim());
          }
        }
      }
      if (role === "assistant" && (recipient == null || recipient === "all") && textChunks.length > 0) {
        assistantText = textChunks.join("\n");
      }
    } else if (role === "assistant" && (recipient == null || recipient === "all")) {
      const reply = trimText(entry.text);
      if (reply) assistantText = reply;
    }
  }

  return {
    hasImageToolActivity,
    generatedImageCount: assetPointers.size,
    imageTitle,
    assistantText,
  };
}

/**
 * Official 26.1120 Images generation flow (ezqO + PUfA):
 * Submits a ChatGPT conversation turn with `system_hints: ["picture_v2"]`
 * over the verified native `/backend-api/f/conversation` SSE pipeline.
 * Does not fake results, retry dispatched completions, or bypass challenges.
 */
export async function generateImageFromPrompt(input: GenerateImageInput): Promise<ImageGenerationResult> {
  const prompt = input.prompt.trim();
  if (!input.access.available) {
    throw { code: "forbidden", message: "当前账号暂不支持图像。", completionDispatched: false };
  }
  if (!prompt) {
    throw { code: "invalid_request", message: "请输入想创建的图像描述。", completionDispatched: false };
  }
  input.signal.throwIfAborted();

  let lastPhase: ImageGenerationPhase = "preparing";
  let lastTitle: string | null = null;
  const emitProgress = (phase: ImageGenerationPhase, label: string, imageTitle: string | null = lastTitle) => {
    if (input.signal.aborted) return;
    lastPhase = phase;
    lastTitle = imageTitle;
    input.onProgress?.({ phase, label, imageTitle });
  };

  emitProgress("preparing", "正在提交图像生成请求…", null);
  let model: string;
  try {
    model = await resolveImageModelSlug(input.access, input.signal);
  } catch (error) {
    if (isRecord(error) && "completionDispatched" in error) throw error;
    throw {
      code: isRecord(error) && typeof error.code === "string" ? error.code : "chatgpt_preparation_failed",
      message: errorText(error),
      completionDispatched: false,
    };
  }
  input.signal.throwIfAborted();

  const userMessage = createChatgptUserMessage({
    id: crypto.randomUUID(),
    prompt,
    createdAt: Date.now(),
  });
  const body = createChatgptTextRequest({
    model,
    thinkingEffort: null,
    messages: [userMessage],
    parentMessageId: CHATGPT_CLIENT_ROOT,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    systemHints: ["picture_v2"],
    isTemporaryChat: false,
  });

  const stream = createChatgptStreamState();
  let notifiedConversationId: string | null = null;
  let accepted = false;

  await submitChatgptText({
    identity: input.access.identity,
    body,
    signal: input.signal,
    onResponseAccepted: () => {
      if (accepted || input.signal.aborted) return;
      accepted = true;
      input.onAccepted?.();
      emitProgress("accepted", "请求已接受，正在启动图像生成…", lastTitle);
    },
    onFrame: frame => {
      if (input.signal.aborted) return;
      const outcome = applyChatgptStreamFrame(stream, frame);
      if (outcome.kind === "error") {
        throw new Error(errorText(outcome.error));
      }
      const currentConversationId = stream.conversationId ?? stream.mainStreamComplete?.conversationId ?? null;
      if (currentConversationId && currentConversationId !== notifiedConversationId) {
        notifiedConversationId = currentConversationId;
        input.onConversationId?.(currentConversationId);
      }
      const snapshot = inspectImageGenerationStream(stream);
      if (snapshot.generatedImageCount > 0) {
        if (lastPhase !== "finalizing" || snapshot.imageTitle !== lastTitle) {
          emitProgress("finalizing", "图像已生成，正在同步到「我的图像」…", snapshot.imageTitle);
        }
      } else if (snapshot.hasImageToolActivity) {
        if (lastPhase !== "generating" || snapshot.imageTitle !== lastTitle) {
          emitProgress("generating", snapshot.imageTitle ? `正在生成「${snapshot.imageTitle}」…` : "正在生成图像…", snapshot.imageTitle);
        }
      }
    },
  });

  input.signal.throwIfAborted();
  if (stream.transport !== "done") {
    const closed = closeChatgptStream(stream, "eof");
    throw new Error(closed.kind === "error" ? errorText(closed.error) : "图像生成流结束尚未确认。");
  }

  const finalSnapshot = inspectImageGenerationStream(stream);
  return {
    conversationId: stream.conversationId ?? stream.mainStreamComplete?.conversationId ?? null,
    generatedImageCount: finalSnapshot.generatedImageCount,
    imageTitle: finalSnapshot.imageTitle,
    assistantText: finalSnapshot.assistantText,
  };
}

export async function stopImageGeneration(
  access: ImagesAccess,
  conversationId: string,
  signal: AbortSignal,
): Promise<void> {
  await stopChatgptText(access.identity, conversationId, signal);
}
