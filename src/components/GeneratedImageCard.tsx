import React, { useEffect, useRef, useState } from "react";
import type { TurnItem } from "../types";
import { saveGeneratedImageBytes } from "../imageSave";
import { ImageLightbox } from "./ImageLightbox";

export function generatedImageState(item: TurnItem, turnStatus?: string) {
  if (item.failure?.type === "usageLimitExceeded") {
    const reset = item.failure.resetsAt;
    const date = typeof reset === "number" ? new Date(reset * 1000) : null;
    return { message: `图片生成额度已用尽（${item.failure.limitId}）${date && Number.isFinite(date.getTime()) ? `，重置时间：${date.toISOString()}` : ""}` };
  }
  if (item.failure || item.status === "failed") {
    return { message: `图片生成失败${item.failure?.message ? `：${item.failure.message}` : ""}` };
  }
  if (["interrupted", "cancelled", "canceled"].includes(item.status || "") ||
    (turnStatus === "interrupted" && item.status !== "completed")) return { message: "图片生成已中断" };
  if (item.status !== "completed") return { message: item.status === "inProgress" ? "图片生成中…" : "图片生成状态尚未确认" };
  const result = typeof item.savedPath === "string" && item.savedPath.trim()
    ? item.savedPath : typeof item.result === "string" ? item.result.trim() : "";
  if (!result) return { message: item.fileId ? "图片已生成，附件内容暂时无法读取" : "图片生成未返回可显示的结果" };
  if (/^(?:[a-z]:[/\\]|\/|\\\\)/i.test(result)) return { message: "生成图片", path: result };
  if (/^(?:https?:\/\/|data:image\/)/i.test(result)) return { message: "生成图片", src: result };
  if (/^[a-z0-9+/\s]+={0,2}$/i.test(result)) return { message: "生成图片", src: `data:image/png;base64,${result.replace(/\s/g, "")}` };
  return { message: "图片结果格式无法识别" };
}

function ImageOutlineIconSvg() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  );
}

export function GeneratedImageCard({ item, turnStatus, onOpenFile }: {
  item: TurnItem;
  turnStatus?: string;
  onOpenFile: (path: string) => void;
}) {
  const image = generatedImageState(item, turnStatus);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ source: string; message: string; error?: boolean } | null>(null);
  const previewTriggerRef = useRef<HTMLButtonElement>(null);
  const savingRef = useRef(false);
  const source = image.src || image.path || null;
  const currentSource = useRef(source);
  currentSource.current = source;
  useEffect(() => () => { currentSource.current = null; }, []);
  useEffect(() => { setLightboxOpen(false); }, [source]);
  const save = async () => {
    if (!source || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const path = await saveGeneratedImageBytes(image);
      if (path && currentSource.current === source) setSaveFeedback({ source, message: `已保存：${path}` });
    } catch (error) {
      if (currentSource.current === source) setSaveFeedback({ source, message: `无法保存图片：${String(error)}`, error: true });
    } finally {
      savingRef.current = false;
      if (currentSource.current) setSaving(false);
    }
  };
  return (
    <div
      className="image-item-card image-generated-card"
      data-image-status={item.status || ""}
    >
      <div className="image-generated-header">
        <span className="image-generated-icon" aria-hidden="true">
          <ImageOutlineIconSvg />
        </span>
        <span className="image-generated-status" role="status">{image.message}</span>
        {(image.path || source) && (
          <div className="image-generated-actions">
            {image.path && (
              <button
                type="button"
                className="image-generated-action-btn"
                onClick={() => onOpenFile(image.path!)}
              >
                查看图片：{image.path.split(/[/\\]/).pop()}
              </button>
            )}
            {source && (
              <button
                type="button"
                className="image-generated-action-btn"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? "正在保存…" : "保存图片…"}
              </button>
            )}
          </div>
        )}
      </div>
      {image.src && (failedSource === image.src
        ? <span className="image-generated-alert" role="alert">图片无法加载，请检查结果是否可用。</span>
        : <button
            ref={previewTriggerRef}
            type="button"
            className="image-generated-preview-trigger"
            data-appshot-id={item.id || "generated-image"}
            aria-label="打开图片预览"
            title="打开图片预览"
            style={{ padding: 0, border: "none", background: "transparent", cursor: "zoom-in", display: "block", width: "fit-content", maxWidth: "100%" }}
            onClick={() => setLightboxOpen(true)}
          >
            <img
              className="image-generated-preview"
              src={image.src}
              alt="生成的图像"
              onError={() => setFailedSource(image.src!)}
            />
          </button>)}
      {lightboxOpen && source && (
        <ImageLightbox
          id={item.id || "generated-image"}
          title={item.revisedPrompt?.trim() || "生成的图像"}
          src={source}
          localPath={image.path}
          trigger={previewTriggerRef}
          onClose={() => setLightboxOpen(false)}
          onImageError={() => { if (image.src) setFailedSource(image.src); }}
          onDownload={async () => { await save(); }}
        />
      )}
      {saveFeedback?.source === source && (
        <span
          className={`image-generated-feedback${saveFeedback.error ? " is-error" : ""}`}
          role={saveFeedback.error ? "alert" : "status"}
        >
          {saveFeedback.message}
        </span>
      )}
      {item.revisedPrompt && <p className="image-generated-prompt">{item.revisedPrompt}</p>}
    </div>
  );
}
