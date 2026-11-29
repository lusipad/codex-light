import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, CloseIcon, CopyIcon, SendIcon, SparklesIcon, SquarePlusIcon } from "./Icons";
import { MarkdownView } from "./MarkdownView";
import { callAppServer, tauriListen } from "../bridge";
import { copyTextToClipboard } from "../clipboard";
import { extractTextFromItem } from "../threadText";
import "./SideChatPanel.css";

export interface SideChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
}

export interface SideChatPanelProps {
  initialPrompt?: string;
  workspacePath?: string;
  onClose?: () => void;
  onFocusMainChat?: () => void;
  onInsertToMainChat?: (content: string) => void;
}

interface ActiveSideTurn {
  threadId: string;
  turnId: string | null;
  assistantMsgId: string;
  hasDelta: boolean;
}

function formatServerError(params: any): string {
  if (!params) return "未知服务错误";
  if (typeof params === "string") return params;
  if (typeof params.message === "string" && params.message.trim()) return params.message.trim();
  if (typeof params.summary === "string" && params.summary.trim()) return params.summary.trim();
  if (params.error) return formatServerError(params.error);
  try {
    return JSON.stringify(params);
  } catch {
    return String(params);
  }
}

function extractAgentTextFromItems(items: any[] | undefined): string {
  if (!Array.isArray(items)) return "";
  return items
    .filter((it) => it && (it.type === "agentMessage" || it.type === "assistantMessage" || it.type === "assistant"))
    .map((it) => extractTextFromItem(it))
    .filter(Boolean)
    .join("\n\n")
    .trim();
}

export const SideChatPanel: React.FC<SideChatPanelProps> = ({
  initialPrompt = "",
  workspacePath,
  onClose,
  onFocusMainChat,
  onInsertToMainChat,
}) => {
  const [messages, setMessages] = useState<SideChatMessage[]>([
    {
      id: "intro",
      role: "assistant",
      content:
        "这是你的**独立侧边对话 (Side Chat)**。\n\n你可以在此就主对话的代码细节、特定选区或思路进行快速深入探索，而不会影响主对话的上下文与工作树状态。",
      createdAt: Date.now(),
    },
  ]);
  const [input, setInput] = useState<string>(initialPrompt);
  const [isSending, setIsSending] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sideThreadIdRef = useRef<string | null>(null);
  const activeTurnRef = useRef<ActiveSideTurn | null>(null);
  const mountedRef = useRef<boolean>(true);
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeTurnRef.current = null;
      if (focusTimerRef.current !== null) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
      if (copiedTimerRef.current !== null) {
        clearTimeout(copiedTimerRef.current);
        copiedTimerRef.current = null;
      }
    };
  }, []);

  // Subscribe to real app-server streaming notifications for the active side-chat thread
  useEffect(() => {
    let disposed = false;
    let unlistenFn: (() => void) | null = null;

    const handleNotification = (payload: any) => {
      if (disposed || !mountedRef.current) return;
      const active = activeTurnRef.current;
      if (!active) return;

      const method = payload?.method;
      const params = payload?.params ?? {};
      const eventThreadId: string | null =
        params?.threadId ?? params?.thread?.id ?? params?.conversationId ?? null;
      const eventTurnId: string | null = params?.turnId ?? params?.turn?.id ?? null;

      if (method === "item/agentMessage/delta" || method === "codex/event/agent_message_delta") {
        if (eventThreadId && eventThreadId !== active.threadId) return;
        if (!eventThreadId) return;
        if (active.turnId && eventTurnId && eventTurnId !== active.turnId) return;
        const delta = params?.delta || params?.text || "";
        if (!delta) return;
        const replacePlaceholder = !active.hasDelta;
        active.hasDelta = true;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === active.assistantMsgId
              ? { ...m, content: replacePlaceholder ? delta : m.content + delta }
              : m
          )
        );
        return;
      }

      if (method === "item/completed") {
        if (eventThreadId !== active.threadId) return;
        if (active.turnId && eventTurnId && eventTurnId !== active.turnId) return;
        const item = params?.item;
        if (!item || (item.type !== "agentMessage" && item.type !== "assistantMessage" && item.type !== "assistant")) {
          return;
        }
        const fullText = extractTextFromItem(item).trim();
        if (!fullText) return;
        active.hasDelta = true;
        setMessages((prev) =>
          prev.map((m) => (m.id === active.assistantMsgId ? { ...m, content: fullText } : m))
        );
        return;
      }

      if (method === "turn/completed") {
        if (eventThreadId !== active.threadId) return;
        if (active.turnId && eventTurnId && eventTurnId !== active.turnId) return;
        const turn = params?.turn;
        const turnStatus = turn?.status;
        const turnError = turn?.error;
        const completedText = extractAgentTextFromItems(turn?.items);
        const targetMsgId = active.assistantMsgId;
        const hadDelta = active.hasDelta;
        const targetThreadId = active.threadId;

        activeTurnRef.current = null;

        if (turnStatus === "failed" || turnError) {
          const errText = formatServerError(turnError || "本轮执行失败");
          setErrorBanner(`侧边对话执行失败：${errText}`);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === targetMsgId
                ? {
                    ...m,
                    role: hadDelta ? "assistant" : "system",
                    content: hadDelta ? `${m.content}\n\n> 执行失败：${errText}` : `侧边对话执行失败：${errText}`,
                  }
                : m
            )
          );
          setIsSending(false);
          return;
        }

        if (completedText) {
          setMessages((prev) =>
            prev.map((m) => (m.id === targetMsgId ? { ...m, content: completedText } : m))
          );
          setIsSending(false);
          return;
        }

        if (hadDelta) {
          setIsSending(false);
          return;
        }

        // No delta and no inline turn items: perform a single authoritative read of the completed turn.
        void callAppServer<{ thread?: { turns?: any[] } }>("thread/read", {
          threadId: targetThreadId,
        })
          .then((readRes) => {
            if (disposed || !mountedRef.current) return;
            const turns = readRes?.thread?.turns;
            const lastTurn = Array.isArray(turns) && turns.length > 0 ? turns[turns.length - 1] : null;
            const textResponse = extractAgentTextFromItems(lastTurn?.items);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === targetMsgId
                  ? {
                      ...m,
                      content: textResponse || "本轮已完成，未返回文本回复。",
                    }
                  : m
              )
            );
          })
          .catch((err) => {
            if (disposed || !mountedRef.current) return;
            const errMsg = err instanceof Error ? err.message : String(err);
            setErrorBanner(`读取侧边对话结果失败：${errMsg}`);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === targetMsgId
                  ? { ...m, role: "system", content: `读取侧边对话结果失败：${errMsg}` }
                  : m
              )
            );
          })
          .finally(() => {
            if (!disposed && mountedRef.current) setIsSending(false);
          });
        return;
      }

      if (method === "error") {
        if (eventThreadId && eventThreadId !== active.threadId) return;
        const errText = formatServerError(params);
        const targetMsgId = active.assistantMsgId;
        const hadDelta = active.hasDelta;
        activeTurnRef.current = null;
        setErrorBanner(`侧边对话出错：${errText}`);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === targetMsgId
              ? {
                  ...m,
                  role: hadDelta ? "assistant" : "system",
                  content: hadDelta ? `${m.content}\n\n> 错误：${errText}` : `侧边对话出错：${errText}`,
                }
              : m
          )
        );
        setIsSending(false);
      }
    };

    void tauriListen<any>("app-server:notification", handleNotification)
      .then((unlisten) => {
        if (disposed) {
          unlisten();
        } else {
          unlistenFn = unlisten;
        }
      })
      .catch((err) => {
        if (!disposed && mountedRef.current) {
          setErrorBanner(`无法订阅侧边对话事件：${err instanceof Error ? err.message : String(err)}`);
        }
      });

    return () => {
      disposed = true;
      unlistenFn?.();
      unlistenFn = null;
    };
  }, []);

  // When initialPrompt changes (e.g. from Ask in side chat), fill input and focus
  useEffect(() => {
    if (initialPrompt) {
      setInput(initialPrompt);
      if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current);
      focusTimerRef.current = setTimeout(() => {
        focusTimerRef.current = null;
        if (!mountedRef.current) return;
        inputRef.current?.focus();
        inputRef.current?.setSelectionRange(initialPrompt.length, initialPrompt.length);
      }, 50);
    }
    return () => {
      if (focusTimerRef.current !== null) {
        clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, [initialPrompt]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isSending) return;

    const now = Date.now();
    const userMsg: SideChatMessage = {
      id: `user-${now}`,
      role: "user",
      content: text,
      createdAt: now,
    };
    const assistantMsgId = `assistant-${now}`;
    const placeholderAssistant: SideChatMessage = {
      id: assistantMsgId,
      role: "assistant",
      content: "正在思考与整理回答…",
      createdAt: now,
    };

    setErrorBanner(null);
    setMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setInput("");
    setIsSending(true);

    try {
      let threadId = sideThreadIdRef.current;
      if (!threadId) {
        const sideThreadRes = await callAppServer<{ thread?: { id: string } }>("thread/start", {
          cwd: workspacePath || undefined,
          approvalPolicy: "never",
          sandbox: "workspace-write",
        });
        if (!mountedRef.current) return;
        threadId = sideThreadRes?.thread?.id ?? null;
        if (!threadId) {
          throw new Error("服务端未返回有效的侧边对话会话 ID");
        }
        sideThreadIdRef.current = threadId;
      }

      // Register active turn before turn/start resolves so early deltas/completions are captured.
      activeTurnRef.current = {
        threadId,
        turnId: null,
        assistantMsgId,
        hasDelta: false,
      };

      const turnRes = await callAppServer<{ turn?: { id: string; status?: string } }>("turn/start", {
        threadId,
        input: [{ type: "text", text }],
        summary: "auto",
      });
      if (!mountedRef.current) return;

      if (!turnRes?.turn?.id) {
        throw new Error("服务端未能启动侧边对话轮次");
      }
      if (activeTurnRef.current?.assistantMsgId === assistantMsgId) {
        activeTurnRef.current.turnId = turnRes.turn.id;
      }
    } catch (err: any) {
      if (activeTurnRef.current?.assistantMsgId === assistantMsgId) {
        activeTurnRef.current = null;
      }
      if (!mountedRef.current) return;
      const errMsg = err?.message || String(err);
      setErrorBanner(`侧边对话遇到问题：${errMsg}`);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, role: "system", content: `侧边对话遇到问题：${errMsg}` }
            : m
        )
      );
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
    // Alt+L or Shift+Escape to focus main chat
    if ((e.altKey && e.key.toLowerCase() === "l") || (e.shiftKey && e.key === "Escape")) {
      e.preventDefault();
      onFocusMainChat?.();
    }
  };

  const handleNewSideChat = () => {
    sideThreadIdRef.current = null;
    activeTurnRef.current = null;
    setIsSending(false);
    setErrorBanner(null);
    setMessages([
      {
        id: `intro-${Date.now()}`,
        role: "assistant",
        content: "已开启新的侧边对话空白画板。",
        createdAt: Date.now(),
      },
    ]);
    setInput("");
    inputRef.current?.focus();
  };

  const handleCopyMessage = async (msg: SideChatMessage) => {
    const ok = await copyTextToClipboard(msg.content);
    if (!mountedRef.current) return;
    if (!ok) {
      setErrorBanner("无法复制到剪贴板，请重试。");
      return;
    }
    setCopiedMsgId(msg.id);
    if (copiedTimerRef.current !== null) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => {
      copiedTimerRef.current = null;
      if (mountedRef.current) setCopiedMsgId(null);
    }, 1500);
  };

  return (
    <div className="side-chat-panel" role="region" aria-label="侧边独立对话">
      <div className="side-chat-header">
        <div className="side-chat-header-title">
          <span className="accent-icon"><SparklesIcon size={14} /></span>
          <strong>侧边对话</strong>
          <span className="side-chat-badge">Side Chat</span>
        </div>
        <div className="side-chat-header-actions">
          <button
            type="button"
            className="side-chat-icon-btn"
            onClick={handleNewSideChat}
            title="开启新的侧边对话"
          >
            <SquarePlusIcon size={14} />
          </button>
          {onFocusMainChat && (
            <button
              type="button"
              className="side-chat-icon-btn"
              onClick={onFocusMainChat}
              title="聚焦回主聊天 (Shift+Esc / Alt+L)"
            >
              <ArrowLeftIcon size={14} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="side-chat-icon-btn"
              onClick={onClose}
              title="关闭侧边对话标签"
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>
      </div>

      {errorBanner && (
        <div role="alert" className="side-chat-error-banner" style={{ padding: "6px 12px", fontSize: "12px", color: "#f87171", background: "rgba(239, 68, 68, 0.1)", borderBottom: "1px solid rgba(239, 68, 68, 0.2)" }}>
          {errorBanner}
        </div>
      )}

      <div className="side-chat-messages" ref={scrollRef}>
        {messages.map((msg) => (
          <div key={msg.id} className={`side-chat-bubble ${msg.role}`}>
            <div className="side-chat-bubble-content">
              <MarkdownView content={msg.content} />
            </div>
            {msg.role === "assistant" && (
              <div className="side-chat-bubble-actions">
                <button
                  type="button"
                  className="side-bubble-action-btn"
                  onClick={() => void handleCopyMessage(msg)}
                  title="复制此回答"
                >
                  <CopyIcon size={12} />
                  <span>{copiedMsgId === msg.id ? "已复制" : "复制"}</span>
                </button>
                {onInsertToMainChat && (
                  <button
                    type="button"
                    className="side-bubble-action-btn"
                    onClick={() => onInsertToMainChat(msg.content)}
                    title="将此内容作为回答引用引入主聊天"
                  >
                    <span>引入主聊天</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="side-chat-composer">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="在侧边快速深入提问… (Enter 发送，Shift+Enter 换行)"
          rows={2}
          disabled={isSending}
        />
        <div className="side-chat-composer-footer">
          <span className="side-chat-hint">Shift+Esc 聚焦主聊天</span>
          <button
            type="button"
            className="side-chat-send-btn"
            onClick={() => void handleSend()}
            disabled={!input.trim() || isSending}
            title="发送提问"
          >
            <SendIcon size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
