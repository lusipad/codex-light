import React, { useEffect, useRef, useState } from "react";
import type { ProfilePhotoMimeType, ProfilePhotoUploadInput } from "../accountProfile";

const CROP_VIEWPORT_PX = 220;
const OUTPUT_SIZE_PX = 512;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.1;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set<ProfilePhotoMimeType>(["image/jpeg", "image/png", "image/webp"]);

export interface ProfilePhotoCropModalProps {
  open: boolean;
  file: File | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (upload: ProfilePhotoUploadInput, previewDataUrl: string) => void | Promise<void>;
}

function clampOffset(offset: { x: number; y: number }, natural: { width: number; height: number }, zoom: number) {
  const baseScale = Math.max(CROP_VIEWPORT_PX / natural.width, CROP_VIEWPORT_PX / natural.height);
  const drawW = natural.width * baseScale * zoom;
  const drawH = natural.height * baseScale * zoom;
  const maxX = Math.max(0, (drawW - CROP_VIEWPORT_PX) / 2);
  const maxY = Math.max(0, (drawH - CROP_VIEWPORT_PX) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, offset.x)),
    y: Math.max(-maxY, Math.min(maxY, offset.y)),
  };
}

function sanitizeFilename(name: string, mimeType: ProfilePhotoMimeType): string {
  const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const stem = name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48);
  return `${stem || "avatar"}.${ext}`;
}

export function ProfilePhotoCropModal({
  open,
  file,
  busy = false,
  onCancel,
  onConfirm,
}: ProfilePhotoCropModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setNatural(null);
    setError(null);
    setProcessing(false);
    if (!open || !file) {
      setDataUrl(null);
      return;
    }
    if (!ALLOWED_MIME_TYPES.has(file.type as ProfilePhotoMimeType)) {
      setDataUrl(null);
      setError("仅支持 JPEG、PNG 或 WebP 格式的图片。");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setDataUrl(null);
      setError("图片大小不能超过 5 MB。");
      return;
    }
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (cancelled) return;
      if (typeof reader.result === "string") setDataUrl(reader.result);
      else setError("无法处理头像");
    };
    reader.onerror = () => {
      if (!cancelled) setError("无法处理头像");
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
    };
  }, [open, file]);

  if (!open) return null;

  const updateZoom = (nextRaw: number) => {
    const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(nextRaw.toFixed(2))));
    setZoom(nextZoom);
    if (natural) {
      setOffset(prev => clampOffset(prev, natural, nextZoom));
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLImageElement>) => {
    if (!natural || busy || processing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLImageElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || !natural) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setOffset(clampOffset({ x: drag.originX + dx, y: drag.originY + dy }, natural, zoom));
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLImageElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
  };

  const handleImageKeyDown = (event: React.KeyboardEvent<HTMLImageElement>) => {
    if (!natural || busy || processing) return;
    const step = event.shiftKey ? 12 : 4;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setOffset(prev => clampOffset({ x: prev.x - step, y: prev.y }, natural, zoom));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setOffset(prev => clampOffset({ x: prev.x + step, y: prev.y }, natural, zoom));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOffset(prev => clampOffset({ x: prev.x, y: prev.y - step }, natural, zoom));
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setOffset(prev => clampOffset({ x: prev.x, y: prev.y + step }, natural, zoom));
    }
  };

  const handleConfirm = async () => {
    if (!file || !natural || !imgRef.current || busy || processing) return;
    setProcessing(true);
    setError(null);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE_PX;
      canvas.height = OUTPUT_SIZE_PX;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw Error("无法处理头像");

      const baseScale = Math.max(CROP_VIEWPORT_PX / natural.width, CROP_VIEWPORT_PX / natural.height);
      const drawW = natural.width * baseScale * zoom;
      const drawH = natural.height * baseScale * zoom;
      const ratio = OUTPUT_SIZE_PX / CROP_VIEWPORT_PX;
      const drawX = (CROP_VIEWPORT_PX - drawW) / 2 + offset.x;
      const drawY = (CROP_VIEWPORT_PX - drawH) / 2 + offset.y;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        imgRef.current,
        drawX * ratio,
        drawY * ratio,
        drawW * ratio,
        drawH * ratio,
      );

      const outputMime: ProfilePhotoMimeType = file.type === "image/png" ? "image/png" : "image/jpeg";
      const exportedUrl = outputMime === "image/png"
        ? canvas.toDataURL("image/png")
        : canvas.toDataURL("image/jpeg", 0.92);
      const commaIdx = exportedUrl.indexOf(",");
      if (commaIdx < 0) throw Error("无法处理头像");
      const bytesBase64 = exportedUrl.slice(commaIdx + 1);
      if (!bytesBase64) throw Error("无法处理头像");

      await onConfirm(
        {
          filename: sanitizeFilename(file.name, outputMime),
          mimeType: outputMime,
          bytesBase64,
        },
        exportedUrl,
      );
    } catch {
      setError("无法处理头像");
    } finally {
      setProcessing(false);
    }
  };

  const baseScale = natural
    ? Math.max(CROP_VIEWPORT_PX / natural.width, CROP_VIEWPORT_PX / natural.height)
    : 1;
  const displayW = natural ? natural.width * baseScale * zoom : CROP_VIEWPORT_PX;
  const displayH = natural ? natural.height * baseScale * zoom : CROP_VIEWPORT_PX;
  const imgLeft = (CROP_VIEWPORT_PX - displayW) / 2 + offset.x;
  const imgTop = (CROP_VIEWPORT_PX - displayH) / 2 + offset.y;
  const controlsDisabled = !natural || busy || processing;

  return (
    <dialog
      ref={dialogRef}
      className="codex-modal-dialog profile-crop-dialog"
      aria-labelledby="profile-crop-title"
      onCancel={event => {
        event.preventDefault();
        if (!busy && !processing) onCancel();
      }}
      onKeyDown={event => {
        if (event.key === "Escape" && (event.nativeEvent?.isComposing || event.keyCode === 229)) {
          event.preventDefault();
          event.stopPropagation?.();
        }
      }}
    >
      <div className="profile-modal-header">
        <h3 id="profile-crop-title">调整您的图片</h3>
        <p className="profile-modal-subtitle">拖动图片调整位置，并使用滑块调整缩放</p>
      </div>

      {error && (
        <p role="alert" className="profile-modal-error">
          {error}
        </p>
      )}

      <div className="profile-crop-stage">
        <div
          className="profile-crop-viewport"
          data-shape="circle"
          style={{ width: CROP_VIEWPORT_PX, height: CROP_VIEWPORT_PX }}
        >
          {dataUrl && (
            <img
              ref={imgRef}
              src={dataUrl}
              alt=""
              aria-label="拖动图片调整位置，并使用滑块调整缩放"
              className="profile-crop-image"
              draggable={false}
              tabIndex={controlsDisabled ? -1 : 0}
              style={{
                width: displayW,
                height: displayH,
                transform: `translate(${imgLeft}px, ${imgTop}px)`,
              }}
              onLoad={event => {
                const target = event.currentTarget;
                if (target.naturalWidth > 0 && target.naturalHeight > 0) {
                  setNatural({ width: target.naturalWidth, height: target.naturalHeight });
                  setOffset({ x: 0, y: 0 });
                } else {
                  setError("无法处理头像");
                }
              }}
              onError={() => setError("无法处理头像")}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onKeyDown={handleImageKeyDown}
            />
          )}
        </div>
      </div>

      <div className="profile-crop-zoom-row">
        <button
          type="button"
          className="secondary-btn profile-crop-zoom-btn"
          aria-label="缩小"
          disabled={controlsDisabled || zoom <= MIN_ZOOM}
          onClick={() => updateZoom(zoom - ZOOM_STEP)}
        >
          −
        </button>
        <input
          type="range"
          name="zoom"
          className="profile-crop-slider"
          aria-label="缩放头像图片"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          disabled={controlsDisabled}
          onChange={event => updateZoom(Number(event.target.value))}
        />
        <button
          type="button"
          className="secondary-btn profile-crop-zoom-btn"
          aria-label="放大"
          disabled={controlsDisabled || zoom >= MAX_ZOOM}
          onClick={() => updateZoom(zoom + ZOOM_STEP)}
        >
          +
        </button>
      </div>

      <div className="public-profile-edit-actions">
        <button type="button" className="secondary-btn" disabled={busy || processing} onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className="primary-btn"
          disabled={controlsDisabled || Boolean(error)}
          onClick={() => void handleConfirm()}
        >
          {busy || processing ? "正在保存…" : "保存"}
        </button>
      </div>
    </dialog>
  );
}
