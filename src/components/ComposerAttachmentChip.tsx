import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { FilePreviewResult } from "../types";
import {
  PASTE_INLINE_RESTORE_MAX_CHARS,
  type ComposerAttachedFileLike,
  type ComposerPastedTextChip,
} from "../composerInputSerialization";
import { CloseIcon, FileCodeIcon, FolderIcon, PaperclipIcon } from "./Icons";
import { ImageLightbox } from "./ImageLightbox";
import "./ComposerAutocomplete.css";

export interface ComposerAttachmentGalleryImage {
  id: string;
  title: string;
  src: string;
  localPath?: string;
}

export interface ComposerAttachmentChipProps {
  file: ComposerAttachedFileLike;
  onRemove: () => void;
  /** Optional sibling images in the composer tray for prev/next lightbox navigation. */
  galleryImages?: readonly ComposerAttachmentGalleryImage[];
}

export const ComposerAttachmentChip: React.FC<ComposerAttachmentChipProps> = ({
  file,
  onRemove,
  galleryImages,
}) => {
  const [preview, setPreview] = useState<string | null>(file.imageDataUrl ?? null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const thumbBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (file.imageDataUrl) {
      setPreview(file.imageDataUrl);
      return;
    }
    if (file.kind !== "image") {
      setPreview(null);
      return;
    }
    let cancelled = false;
    invoke<FilePreviewResult>("fs_read_preview", {
      path: file.path,
      maxBytes: 8 * 1024 * 1024,
    })
      .then((result) => {
        if (!cancelled && result.isImage && result.base64DataUrl) {
          setPreview(result.base64DataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) setPreview(null);
      });
    return () => {
      cancelled = true;
    };
  }, [file.path, file.kind, file.imageDataUrl]);

  useEffect(() => {
    setLightboxIndex(null);
  }, [file.id, file.path, file.imageDataUrl]);

  const isDirectory = file.kind === "directory";
  const resolvedGallery: ComposerAttachmentGalleryImage[] =
    galleryImages && galleryImages.length > 0
      ? [...galleryImages]
      : preview
        ? [
            {
              id: file.id,
              title: file.name,
              src: preview,
              localPath: file.imageDataUrl ? undefined : file.path,
            },
          ]
        : [];

  const selfGalleryIdx = Math.max(
    0,
    resolvedGallery.findIndex((item) => item.id === file.id || item.src === preview)
  );
  const activeLightboxItem =
    lightboxIndex != null && lightboxIndex >= 0 && lightboxIndex < resolvedGallery.length
      ? resolvedGallery[lightboxIndex]
      : null;

  return (
    <>
      <div
        className={`composer-attachment-chip ${preview ? "has-preview" : ""}${isDirectory ? " is-directory" : ""}`}
        data-attachment-kind={file.kind}
        title={file.imageDataUrl ? file.name : file.path}
      >
        {preview ? (
          <button
            ref={thumbBtnRef}
            type="button"
            className="composer-attachment-thumb-btn"
            aria-label={`打开图片预览 ${file.name}`}
            title="打开图片预览"
            onClick={(event) => {
              event.stopPropagation();
              setLightboxIndex(selfGalleryIdx);
            }}
          >
            <img className="composer-attachment-thumb" src={preview} alt={`${file.name} 附件预览`} />
          </button>
        ) : isDirectory ? (
          <FolderIcon size={12} />
        ) : (
          <PaperclipIcon size={12} />
        )}
        <span className="attachment-chip-name">{file.name}</span>
        {file.persisted && (
          <span className="attachment-persisted" title="已保存到当前会话" aria-label="已保存到当前会话">
            ✓
          </span>
        )}
        <button
          type="button"
          className="attachment-chip-remove"
          onClick={onRemove}
          aria-label={`移除附件 ${file.name}`}
          title={`移除附件 ${file.name}`}
        >
          <CloseIcon size={11} />
        </button>
      </div>

      {activeLightboxItem && (
        <ImageLightbox
          id={activeLightboxItem.id}
          title={activeLightboxItem.title}
          src={activeLightboxItem.src}
          localPath={activeLightboxItem.localPath}
          trigger={thumbBtnRef}
          triggerMatchAttr=""
          onClose={() => setLightboxIndex(null)}
          onPrevious={
            resolvedGallery.length > 1
              ? () =>
                  setLightboxIndex((prev) =>
                    prev == null
                      ? selfGalleryIdx
                      : (prev - 1 + resolvedGallery.length) % resolvedGallery.length
                  )
              : undefined
          }
          onNext={
            resolvedGallery.length > 1
              ? () =>
                  setLightboxIndex((prev) =>
                    prev == null ? selfGalleryIdx : (prev + 1) % resolvedGallery.length
                  )
              : undefined
          }
        />
      )}
    </>
  );
};

export interface PastedTextChipProps {
  chip: ComposerPastedTextChip;
  onRemove: () => void;
  onRestoreToEditor?: (text: string) => void;
}

function formatCompactCharCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k 字`;
  }
  return `${count} 字`;
}

export const PastedTextChip: React.FC<PastedTextChipProps> = ({
  chip,
  onRemove,
  onRestoreToEditor,
}) => {
  const [expanded, setExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [expanded]);

  const cardTitle = chip.firstLinePreview || chip.preview || "粘贴的文本";
  const canRestoreInline =
    Boolean(onRestoreToEditor) && chip.charCount <= PASTE_INLINE_RESTORE_MAX_CHARS;

  return (
    <div ref={rootRef} className="composer-pasted-text-chip-wrap" data-pasted-text-chip={chip.id}>
      <div
        className={`composer-attachment-chip composer-pasted-text-chip ${expanded ? "is-expanded" : ""}`}
        title={`${chip.label}（${chip.lineCount} 行 · ${formatCompactCharCount(chip.charCount)}）`}
      >
        <button
          type="button"
          className="composer-pasted-text-trigger"
          aria-expanded={expanded}
          aria-label={`预览粘贴的文本（${chip.lineCount} 行）`}
          onClick={() => setExpanded((prev) => !prev)}
        >
          <FileCodeIcon size={12} />
          <span className="attachment-chip-name">{cardTitle}</span>
          <span className="composer-pasted-text-meta">
            {chip.lineCount} 行 · {formatCompactCharCount(chip.charCount)}
          </span>
        </button>
        {canRestoreInline && onRestoreToEditor && (
          <button
            type="button"
            className="composer-pasted-text-inline-restore-btn"
            onClick={(event) => {
              event.stopPropagation();
              setExpanded(false);
              onRestoreToEditor(chip.text);
            }}
          >
            在文本框中显示
          </button>
        )}
        <button
          type="button"
          className="attachment-chip-remove"
          onClick={onRemove}
          aria-label="移除粘贴的文本附件"
          title="移除粘贴的文本附件"
        >
          <CloseIcon size={11} />
        </button>
      </div>

      {expanded && (
        <div
          className="composer-pasted-text-popover"
          role="dialog"
          aria-modal="true"
          aria-label="粘贴的文本预览"
        >
          <div className="composer-pasted-text-popover-header">
            <div className="composer-pasted-text-popover-title">
              <FileCodeIcon size={13} />
              <span>{cardTitle}</span>
              <span className="composer-pasted-text-popover-stats">
                {chip.lineCount} 行 · {chip.charCount.toLocaleString()} 字符
              </span>
            </div>
            <div className="composer-pasted-text-popover-actions">
              {canRestoreInline && onRestoreToEditor && (
                <button
                  type="button"
                  className="composer-pasted-text-restore-btn"
                  onClick={() => {
                    setExpanded(false);
                    onRestoreToEditor(chip.text);
                  }}
                >
                  在文本框中显示
                </button>
              )}
              <button
                type="button"
                className="composer-pasted-text-close-btn"
                aria-label="关闭粘贴文本预览"
                onClick={() => setExpanded(false)}
              >
                <CloseIcon size={12} />
              </button>
            </div>
          </div>
          <pre className="composer-pasted-text-preview-body">{chip.text}</pre>
        </div>
      )}
    </div>
  );
};
